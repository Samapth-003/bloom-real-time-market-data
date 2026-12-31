import json
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from bloom_real_time_market_data import MODULE, VERSION, Record, analyze, run
from bloom_real_time_market_data.runtime import build


class Contract(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "service.db"
        self.rows = json.loads(
            (
                Path(__file__).resolve().parents[1]
                / "bloom_real_time_market_data/sample.json"
            ).read_text()
        )
        self.key = "a" * 40
        self.client = TestClient(
            build(Record, analyze, MODULE, VERSION, self.path, self.key)
        )
        self.auth = {"Authorization": "Bearer " + self.key}
        self.addCleanup(self.client.close)

    def post(self, data):
        return self.client.post("/v1/ingest", headers=self.auth, json=data)

    def test_public_api(self):
        s = run(self.rows)
        self.assertEqual(s, run(list(reversed(self.rows))))
        self.assertAlmostEqual(s["IN-0001"]["last"], 1453.23)
        self.assertEqual(
            s["IN-0001"]["volume"],
            sum(x["volume"] for x in self.rows if x["entity"] == "IN-0001"),
        )
        self.assertRaises(ValueError, run, [dict(self.rows[0], price=-1)])
        self.assertRaises(ValueError, run, [dict(self.rows[0], volume=True)])
        self.assertRaises(ValueError, run, [dict(self.rows[0], price=float("nan"))])
        same_day = [
            dict(self.rows[0], at="2026-01-02T00:40:00+05:30"),
            dict(self.rows[1], at="2026-01-01T23:40:00+05:30"),
        ]
        self.assertEqual(run(same_day)["IN-0001"]["volume"], self.rows[0]["volume"])

    def test_scope(self):
        self.assertEqual(self.client.get("/healthz").json()["module"], MODULE)
        self.assertEqual(self.client.get("/v1/view").status_code, 401)
        self.assertEqual(
            self.client.post("/v1/ingest", json=self.rows).status_code, 401
        )
        self.assertIn(
            "properties", self.client.get("/v1/schema", headers=self.auth).json()
        )
        with self.assertRaises(ValueError):
            build(Record, analyze, MODULE, VERSION, self.path, self.key, True)

    def test_ingestion_and_replay(self):
        self.assertEqual(self.post(self.rows).json()["changed"], len(self.rows))
        self.assertEqual(self.post(self.rows).json()["changed"], 0)
        result = self.client.get("/v1/view", headers=self.auth).json()
        self.assertEqual(result["summary"], run(self.rows))
        self.assertEqual(result["total"], len(self.rows))
        self.assertTrue(result["records"][0]["at"].endswith("Z"))
        limited = self.client.get(
            "/v1/view?limit=1&entity=" + self.rows[0]["entity"], headers=self.auth
        ).json()
        self.assertEqual(len(limited["records"]), 1)
        self.assertTrue(limited["more"])

    def test_atomic_failure(self):
        a = self.rows[0]
        for extra in [
            dict(at="2026-01-01T12:00"),
            dict(source=" "),
            dict(foo=3),
            dict(source="Conflict"),
        ]:
            self.assertEqual(self.post([a, dict(a, **extra)]).status_code, 422)
        self.assertEqual(
            self.client.get("/v1/view", headers=self.auth).json()["total"], 0
        )
