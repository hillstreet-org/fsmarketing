import json
import os
from pathlib import Path
from unittest.mock import Mock

import pytest
import sentry_sdk
from sentry_sdk.transport import Transport

import monitoring

# Reserved fixture public key only. No network transport is used in these tests.
DSN = "https://" + "a" * 32 + "@" + monitoring.INGEST_HOST + "/" + monitoring.PROJECT_ID


@pytest.fixture(autouse=True)
def reset_enabled(monkeypatch):
    monkeypatch.setattr(monitoring, "_enabled", False)


def test_unset_dsn_does_not_initialize(monkeypatch):
    init = Mock()
    monkeypatch.setattr(sentry_sdk, "init", init)
    assert monitoring.initialize_monitoring({}) is False
    init.assert_not_called()


@pytest.mark.parametrize("dsn", [
    "not-a-dsn", "https://a@example.com/4512446039195648",
    DSN.replace(monitoring.PROJECT_ID, "1"),
    DSN + "?secret=must-not-appear", DSN + "#secret", DSN.replace("https:", "http:"),
])
def test_wrong_destination_is_rejected_without_disclosure(dsn):
    with pytest.raises(ValueError) as error:
        monitoring.initialize_monitoring({"SENTRY_DSN": dsn})
    assert str(error.value) == "SENTRY_DSN must target the authorized hillstreet/open-affiliate project"
    assert "must-not-appear" not in str(error.value)


@pytest.mark.parametrize("rate", ["nan", "inf", "-0.1", "1.1", "not-a-rate"])
def test_invalid_sampling_is_rejected(rate):
    with pytest.raises(ValueError, match="finite number"):
        monitoring.initialize_monitoring({"SENTRY_DSN": DSN, "SENTRY_TRACES_SAMPLE_RATE": rate})


def test_one_initializer_with_explicit_privacy_defaults(monkeypatch):
    init = Mock()
    monkeypatch.setattr(sentry_sdk, "init", init)
    assert monitoring.initialize_monitoring({"SENTRY_DSN": DSN}) is True
    assert monitoring.initialize_monitoring({"SENTRY_DSN": DSN}) is True
    init.assert_called_once()
    options = init.call_args.kwargs
    assert options["traces_sampler"]({"parent_sampled": True}) == 0
    assert options["data_collection"]["user_info"] is False
    assert options["data_collection"]["stack_frame_variables"] is False
    assert options["data_collection"]["http_bodies"] == []
    assert options["max_request_body_size"] == "never"
    assert options["enable_logs"] is False
    assert options["data_collection"]["gen_ai"] == {"inputs": False, "outputs": False}
    assert options["auto_enabling_integrations"] is False


def test_error_payload_drops_inputs_credentials_stderr_and_locals():
    secret = "sensitive-product-password-stderr"
    event = {
        "event_id": "event", "request": {"headers": {"Authorization": secret}, "data": secret},
        "extra": {"stderr": secret}, "user": {"email": secret}, "message": secret,
        "breadcrumbs": {"values": [{"message": secret}]},
        "tags": {"render.job_id": "b" * 32, "product": secret},
        "contexts": {"trace": {"trace_id": "a" * 32, "data": secret}, "custom": secret},
        "exception": {"values": [{"type": "RuntimeError", "value": secret, "stacktrace": {"frames": [{"filename": "/private/main.py", "lineno": 12, "vars": {"password": secret}, "context_line": secret}]}}]},
    }
    clean = monitoring.scrub_event(event, {})
    assert secret not in json.dumps(clean)
    assert clean["tags"] == {"render.job_id": "b" * 32}
    assert clean["exception"]["values"][0]["stacktrace"]["frames"][0] == {"filename": "main.py", "lineno": 12}
    assert "request" in event  # callback did not mutate source payload


def test_transaction_drops_sql_urls_and_arbitrary_span_data():
    secret = "private-url-sql-product"
    clean = monitoring.scrub_transaction({
        "type": "transaction", "transaction": secret, "start_timestamp": 1,
        "spans": [{"span_id": "a" * 16, "op": secret, "description": secret, "data": {"sql": secret}}],
    }, {})
    assert secret not in json.dumps(clean)
    assert clean["transaction"] == "open-affiliate.request"
    assert clean["spans"][0]["description"] == "Operation details redacted"


def test_disabled_wrapper_preserves_result():
    @monitoring.monitor_render
    def run(job, value):
        return value
    assert run("a" * 32, 7) == 7


def test_reporting_failure_cannot_break_worker_failure_recording(monkeypatch):
    monkeypatch.setattr(monitoring, "_enabled", True)
    monkeypatch.setattr(sentry_sdk, "get_current_span", lambda: None)
    monkeypatch.setattr(sentry_sdk, "capture_exception", Mock(side_effect=RuntimeError("transport unavailable")))
    monitoring.capture_render_failure(ValueError("secret"))


def test_real_sdk_uses_only_memory_transport_and_isolates_job_tags(monkeypatch):
    class MemoryTransport(Transport):
        envelopes = []
        def capture_envelope(self, envelope):
            self.envelopes.append(envelope)
    try:
        assert monitoring.initialize_monitoring({"SENTRY_DSN": DSN, "SENTRY_TRACES_SAMPLE_RATE": "1"}, transport=MemoryTransport)
        @monitoring.monitor_render
        def fail(job):
            try:
                raise ValueError("private-content-do-not-export")
            except Exception as error:
                monitoring.capture_render_failure(error)
        fail("a" * 32)
        fail("b" * 32)
        sentry_sdk.flush(timeout=1)
        events = []
        transactions = []
        for envelope in MemoryTransport.envelopes:
            for item in envelope.items:
                if item.headers.get("type") == "event":
                    events.append(item.payload.json)
                if item.headers.get("type") == "transaction":
                    transactions.append(item.payload.json)
        assert len(events) == 2
        assert len(transactions) == 2
        assert {event["tags"]["render.job_id"] for event in events} == {"a" * 32, "b" * 32}
        assert all(t["transaction"] == "open-affiliate.render" for t in transactions)
        assert "private-content-do-not-export" not in json.dumps(events + transactions)
        assert all("gen_ai.conversation.id" not in json.dumps(event) for event in events + transactions)
        assert "render.job_id" not in sentry_sdk.get_isolation_scope()._tags
    finally:
        sentry_sdk.get_client().close(timeout=0)
        sentry_sdk.get_global_scope().set_client(None)
        monitoring._enabled = False


def test_worker_records_caught_failure_and_reports_it(monkeypatch):
    import main
    changes = []
    report = Mock()
    monkeypatch.setattr(main, "capture_render_failure", report)
    monkeypatch.setattr(main, "update", lambda job, status, **kwargs: changes.append(status))
    main.worker("c" * 32, "fixture", [], "cta", "disclosure", [])
    assert changes == ["rendering", "failed"]
    report.assert_called_once()


def test_docker_packages_monitoring_module():
    # The image must ship monitoring.py; other packaged files may vary.
    assert "monitoring.py" in Path("Dockerfile").read_text()


def test_actual_asgi_exception_has_no_http_credentials_or_content():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    class MemoryTransport(Transport):
        envelopes = []
        def capture_envelope(self, envelope):
            self.envelopes.append(envelope)
    try:
        monitoring.initialize_monitoring({"SENTRY_DSN": DSN, "SENTRY_TRACES_SAMPLE_RATE": "1"}, transport=MemoryTransport)
        app = FastAPI()
        @app.post("/test-error")
        async def error_route():
            raise RuntimeError("sensitive-asgi-sentinel")
        with TestClient(app, raise_server_exceptions=False) as client:
            response = client.post("/test-error?private=sensitive-asgi-sentinel", headers={"Authorization":"Bearer sensitive-asgi-sentinel", "Cookie":"private=sensitive-asgi-sentinel"}, json={"product":"sensitive-asgi-sentinel"})
            assert response.status_code == 500
        sentry_sdk.flush(timeout=1)
        payloads = [item.payload.json for envelope in MemoryTransport.envelopes for item in envelope.items if item.headers.get("type") in ("event", "transaction")]
        errors = [p for p in payloads if "exception" in p]
        assert len(errors) == 1
        assert "sensitive-asgi-sentinel" not in json.dumps(payloads)
        assert all("request" not in p and "user" not in p for p in payloads)
    finally:
        sentry_sdk.get_client().close(timeout=0)
        sentry_sdk.get_global_scope().set_client(None)
        monitoring._enabled = False


@pytest.mark.parametrize("phase", ["scope-enter", "tag", "transaction-enter", "transaction-exit", "scope-exit"])
def test_monitoring_failures_execute_worker_exactly_once(monkeypatch, phase):
    monkeypatch.setattr(monitoring, "_enabled", True)
    class Context:
        def __init__(self, name):
            self.name = name
        def __enter__(self):
            if phase == self.name + "-enter":
                raise RuntimeError("telemetry setup failed")
            scope = Mock()
            if phase == "tag":
                scope.set_tag.side_effect = RuntimeError("telemetry tag failed")
            return scope
        def __exit__(self, *args):
            if phase == self.name + "-exit":
                raise RuntimeError("telemetry cleanup failed")
    monkeypatch.setattr(sentry_sdk, "isolation_scope", lambda: Context("scope"))
    monkeypatch.setattr(sentry_sdk, "start_transaction", lambda **kwargs: Context("transaction"))
    function = Mock(return_value="rendered")
    wrapped = monitoring.monitor_render(function)
    assert wrapped("d" * 32) == "rendered"
    function.assert_called_once_with("d" * 32)


def test_cleanup_failure_preserves_original_application_exception(monkeypatch):
    monkeypatch.setattr(monitoring, "_enabled", True)
    class Context:
        def __enter__(self):
            return Mock()
        def __exit__(self, *args):
            raise RuntimeError("telemetry cleanup failed")
    monkeypatch.setattr(sentry_sdk, "isolation_scope", Context)
    monkeypatch.setattr(sentry_sdk, "start_transaction", lambda **kwargs: Context())
    original = ValueError("application failure")
    function = Mock(side_effect=original)
    with pytest.raises(ValueError) as error:
        monitoring.monitor_render(function)("d" * 32)
    assert error.value is original
    function.assert_called_once()


def test_untrusted_sampled_parent_cannot_override_zero_local_budget():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    class MemoryTransport(Transport):
        envelopes = []
        def capture_envelope(self, envelope):
            self.envelopes.append(envelope)
    try:
        monitoring.initialize_monitoring({"SENTRY_DSN": DSN, "SENTRY_TRACES_SAMPLE_RATE": "0"}, transport=MemoryTransport)
        app = FastAPI()
        @app.get("/budget")
        async def budget():
            return {"ok": True}
        with TestClient(app) as client:
            assert client.get("/budget", headers={"sentry-trace": "a" * 32 + "-" + "b" * 16 + "-1"}).status_code == 200
        sentry_sdk.flush(timeout=1)
        assert not any(item.headers.get("type") == "transaction" for envelope in MemoryTransport.envelopes for item in envelope.items)
    finally:
        sentry_sdk.get_client().close(timeout=0)
        sentry_sdk.get_global_scope().set_client(None)
        monitoring._enabled = False
