import sqlite3
from storage import convert_query, connect, initialize

def test_query_placeholders_convert_to_postgres():
    assert convert_query("UPDATE jobs SET status=? WHERE id=?", "postgres") == "UPDATE jobs SET status=%s WHERE id=%s"

def test_query_placeholders_stay_sqlite():
    assert convert_query("SELECT * FROM jobs WHERE id=?", "sqlite") == "SELECT * FROM jobs WHERE id=?"

def test_sqlite_fallback_initializes_and_persists(tmp_path, monkeypatch):
    monkeypatch.delenv("INSFORGE_DATABASE_URL", raising=False)
    path=tmp_path/"jobs.db"
    initialize(path)
    with connect(path) as conn:
        conn.execute("INSERT INTO jobs(id,name,status,created) VALUES(?,?,?,?)", ("job1","Demo","queued",100))
    with connect(path) as conn:
        row=conn.execute("SELECT * FROM jobs WHERE id=?", ("job1",)).fetchone()
        assert row["name"] == "Demo"
        assert row["outputs"] == "[]"

def test_insforge_requires_tls_url(monkeypatch,tmp_path):
    monkeypatch.setenv("INSFORGE_DATABASE_URL", "postgresql://someone:pass@localhost/db?sslmode=disable")
    try:
        connect(tmp_path/"db")
    except ValueError as exc:
        assert "sslmode=require" in str(exc)
    else:
        raise AssertionError("InsForge connection should require TLS")

def test_postgres_connection_uses_only_public_schema(monkeypatch):
    import storage
    import psycopg

    class RawConnection:
        def __init__(self):
            self.statements = []
        def execute(self, sql, params=None):
            self.statements.append(sql)
            return self
    raw = RawConnection()
    monkeypatch.setattr(psycopg, "connect", lambda *args, **kwargs: raw)
    storage.PostgreSQLConnection("postgresql://example/db?sslmode=require")
    assert raw.statements == ["SET search_path TO public"]


def test_postgres_initialize_checks_migrated_table_without_ddl(monkeypatch, tmp_path):
    import storage
    import psycopg

    class FakeDB:
        statements = []
        def __enter__(self):
            return self
        def __exit__(self, *args):
            pass
        def execute(self, sql, params=None):
            self.statements.append(sql)
            return self

    fake = FakeDB()
    monkeypatch.setattr(storage, "_postgres_url", lambda: "postgresql://example/db?sslmode=require")
    monkeypatch.setattr(storage, "connect", lambda path: fake)
    def unexpected_raw_connection(*args, **kwargs):
        raise AssertionError("Postgres schema must come from migrations, not startup DDL")
    monkeypatch.setattr(psycopg, "connect", unexpected_raw_connection)
    storage.initialize(tmp_path/"unused.sqlite")
    assert "SELECT 1 FROM public.jobs LIMIT 1" in fake.statements
    assert not any("CREATE " in sql.upper() for sql in fake.statements)
