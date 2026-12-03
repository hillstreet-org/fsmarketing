"""Optional Sentry server/job monitoring. This renderer has no AI conversations."""
import math
import os
import re
from functools import wraps
from contextlib import ExitStack
from pathlib import Path
from urllib.parse import urlsplit

import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration
from sentry_sdk.integrations.threading import ThreadingIntegration

PROJECT_ID = "4512446039195648"
INGEST_HOST = "o4512041160015872.ingest.us.sentry.io"
_enabled = False


def _trace_context(value):
    return {key: value[key] for key in ("trace_id", "span_id", "parent_span_id", "status") if key in value}


def scrub_event(event, hint):
    # Allowlist the outgoing payload, not a list of guessed secret names.
    safe = {key: event[key] for key in ("event_id", "timestamp", "platform", "level", "environment", "release", "sdk") if key in event}
    trace = event.get("contexts", {}).get("trace", {})
    if trace:
        safe["contexts"] = {"trace": _trace_context(trace)}
    job = event.get("tags", {}).get("render.job_id", "")
    if isinstance(job, str) and re.fullmatch("[a-f0-9]{32}", job):
        safe["tags"] = {"render.job_id": job}
    values = []
    for error in event.get("exception", {}).get("values", []):
        frames = []
        for frame in error.get("stacktrace", {}).get("frames", []):
            frames.append({key: frame[key] for key in ("module", "function", "lineno", "in_app") if key in frame})
            if frame.get("filename"):
                frames[-1]["filename"] = Path(frame["filename"]).name
        value = {"type": error.get("type", "Error"), "value": "Exception details redacted"}
        if frames:
            value["stacktrace"] = {"frames": frames}
        if error.get("mechanism"):
            value["mechanism"] = {key: error["mechanism"][key] for key in ("type", "handled") if key in error["mechanism"]}
        values.append(value)
    if values:
        safe["exception"] = {"values": values}
    return safe


def scrub_transaction(event, hint):
    safe = scrub_event(event, hint)
    safe.update({key: event[key] for key in ("type", "start_timestamp") if key in event})
    safe["transaction"] = "open-affiliate.render" if event.get("transaction") == "render-job" else "open-affiliate.request"
    safe["transaction_info"] = {"source": "custom"}
    safe["spans"] = []
    for span in event.get("spans", []):
        clean = {key: span[key] for key in ("trace_id", "span_id", "parent_span_id", "start_timestamp", "timestamp", "status") if key in span}
        clean["op"] = "app.operation"
        clean["description"] = "Operation details redacted"
        safe["spans"].append(clean)
    return safe


def initialize_monitoring(environ=None, *, transport=None):
    global _enabled
    env = os.environ if environ is None else environ
    dsn = env.get("SENTRY_DSN", "")
    if not dsn:
        return False
    try:
        parsed = urlsplit(dsn)
        valid = (parsed.scheme == "https" and parsed.hostname == INGEST_HOST
                 and parsed.path == "/" + PROJECT_ID and parsed.username
                 and not parsed.password and not parsed.query and not parsed.fragment
                 and parsed.port in (None, 443))
    except ValueError:
        valid = False
    if not valid:
        raise ValueError("SENTRY_DSN must target the authorized hillstreet/open-affiliate project")
    try:
        rate = float(env.get("SENTRY_TRACES_SAMPLE_RATE", "0"))
        if not math.isfinite(rate) or not 0 <= rate <= 1:
            raise ValueError()
    except (ValueError, TypeError):
        raise ValueError("SENTRY_TRACES_SAMPLE_RATE must be a finite number from 0 to 1") from None
    if _enabled:
        return True
    options = dict(
        dsn=dsn,
        environment=env.get("SENTRY_ENVIRONMENT", "development"),
        release=env.get("SENTRY_RELEASE") or None,
        # Enforce the local budget even if an incoming header requests sampling.
        traces_sampler=lambda sampling_context: rate,
        max_request_body_size="never",
        enable_logs=False,
        data_collection={
            "user_info": False,
            "http_headers": {"request": {"mode": "off"}, "response": {"mode": "off"}},
            "cookies": {"mode": "off"},
            "url_query_params": {"mode": "off"},
            "http_bodies": [],
            "frame_context_lines": 0,
            "stack_frame_variables": False,
            "gen_ai": {"inputs": False, "outputs": False},
        },
        default_integrations=False,
        auto_enabling_integrations=False,
        integrations=[FastApiIntegration(), StarletteIntegration(), ThreadingIntegration(propagate_scope=True)],
        before_send=scrub_event,
        before_send_transaction=scrub_transaction,
    )
    if transport is not None:
        options["transport"] = transport
    sentry_sdk.init(**options)
    _enabled = True
    return True


def monitor_render(function):
    @wraps(function)
    def wrapped(job, *args, **kwargs):
        if not _enabled:
            return function(job, *args, **kwargs)
        stack = ExitStack()
        try:
            scope = stack.enter_context(sentry_sdk.isolation_scope())
            if isinstance(job, str) and re.fullmatch("[a-f0-9]{32}", job):
                scope.set_tag("render.job_id", job)
            # A real render job, never a fabricated gen_ai or conversation span.
            stack.enter_context(sentry_sdk.start_transaction(name="render-job", op="task.render"))
        except Exception:
            try:
                stack.close()
            except Exception:
                pass
            return function(job, *args, **kwargs)
        try:
            # Exactly one call: telemetry cleanup must never retry a render.
            return function(job, *args, **kwargs)
        finally:
            try:
                stack.close()
            except Exception:
                pass
    return wrapped


def capture_render_failure(error):
    if not _enabled:
        return
    try:
        span = sentry_sdk.get_current_span()
        if span:
            span.set_status("internal_error")
        sentry_sdk.capture_exception(error)
    except Exception:
        # A telemetry failure must not prevent the application recording job failure.
        pass
