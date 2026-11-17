"""Database layer. InsForge PostgreSQL is primary when INSFORGE_DATABASE_URL is set.
SQLite remains an explicitly documented local fallback until the cloud connection is provisioned.
Never store or log connection strings or tokens.
"""
import os
import sqlite3
from pathlib import Path


def convert_query(sql: str, dialect: str) -> str:
    """Convert DB-API placeholders, preserving existing SQLite queries."""
    if dialect == "postgres":
        return sql.replace("?", "%s")
    return sql


def _postgres_url() -> str | None:
    url = os.getenv("INSFORGE_DATABASE_URL", "").strip()
    if not url:
        return None
    if not url.startswith(("postgresql://", "postgres://")):
        raise ValueError("INSFORGE_DATABASE_URL must be a PostgreSQL connection URL")
    if "sslmode=require" not in url:
        raise ValueError("InsForge connection must specify sslmode=require")
    return url


class PostgreSQLConnection:
    """DB-API compatibility for main.py's existing SQLite query style."""

    def __init__(self, url: str):
        import psycopg
        from psycopg.rows import dict_row
        self.conn = psycopg.connect(url, row_factory=dict_row, connect_timeout=10)
        self.conn.execute("SET search_path TO public")

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback):
        try:
            if exc_type:
                self.conn.rollback()
            else:
                self.conn.commit()
        finally:
            self.conn.close()

    def execute(self, sql, params=None):
        return self.conn.execute(convert_query(sql, "postgres"), params or ())


def connect(database_path: Path):
    url = _postgres_url()
    if url:
        return PostgreSQLConnection(url)
    c = sqlite3.connect(database_path, timeout=30)
    c.row_factory = sqlite3.Row
    return c


def initialize(database_path: Path):
    """Initialize local SQLite only; InsForge DDL is versioned in migrations/."""
    url = _postgres_url()
    if url:
        with connect(database_path) as c:
            c.execute("SELECT 1 FROM public.jobs LIMIT 1")
            c.execute(
                "UPDATE public.jobs SET status='failed',"
                "error='Interrupted by service restart' "
                "WHERE status IN ('queued','rendering')"
            )
        return
    with connect(database_path) as c:
        c.execute("PRAGMA journal_mode=WAL")
        c.execute("""CREATE TABLE IF NOT EXISTS jobs(
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            status TEXT NOT NULL,
            created INTEGER NOT NULL,
            error TEXT,
            outputs TEXT NOT NULL DEFAULT '[]'
        )""")
        c.execute(
            "UPDATE jobs SET status='failed',"
            "error='Interrupted by service restart' "
            "WHERE status IN ('queued','rendering')"
        )
