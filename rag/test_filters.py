"""Unit tests for filters.py. Run from the repo root:
    python -m unittest discover -s rag -p "test_*.py"
"""

import unittest

from filters import STATE_BOOST, filter_and_rank, matches

SCHEMES = [
    {"scheme_name": "Central scholarship", "state": "India", "type": "central", "category": "Education & Learning"},
    {"scheme_name": "Rajasthan scholarship", "state": "Rajasthan", "type": "state", "category": "Education & Learning"},
    {"scheme_name": "Bihar startup", "state": "Bihar", "type": "state", "category": "Business & Entrepreneurship"},
    {"scheme_name": "Central crop cover", "state": "India", "type": "central", "category": "Agriculture,Rural & Environment"},
    {"scheme_name": "CM scheme, state unnamed", "state": "", "type": "state", "category": "Agriculture,Rural & Environment"},
]


def names(hits):
    return [s["scheme_name"] for s, _ in hits]


class MatchesTest(unittest.TestCase):
    def test_state_keeps_own_and_central_schemes(self):
        kept = [s["scheme_name"] for s in SCHEMES if matches(s, state="rajasthan")]
        self.assertEqual(kept, ["Central scholarship", "Rajasthan scholarship", "Central crop cover"])

    def test_type_filters(self):
        self.assertTrue(all(s["type"] == "central" for s in SCHEMES if matches(s, type_="central")))
        self.assertFalse(matches(SCHEMES[0], state="rajasthan", type_="state"))

    def test_category_aliases(self):
        self.assertTrue(matches(SCHEMES[2], category="startup"))
        self.assertFalse(matches(SCHEMES[1], category="startup"))

    def test_all_and_blank_mean_no_filter(self):
        for value in ("", "All", "all india", None):
            self.assertTrue(matches(SCHEMES[2], state=value, type_=value, category=value))

    def test_unnamed_state_scheme_only_shows_without_state_filter(self):
        self.assertTrue(matches(SCHEMES[4]))
        self.assertFalse(matches(SCHEMES[4], state="punjab"))


class RankTest(unittest.TestCase):
    ids = [0, 1, 2, 3, 4]

    def test_sorted_by_distance_without_state(self):
        hits = filter_and_rank([0.5, 0.6, 0.7, 0.8, 0.9], self.ids, SCHEMES)
        self.assertEqual([d for _, d in hits], [0.5, 0.6, 0.7, 0.8, 0.9])

    def test_home_state_gets_boost(self):
        # Rajasthan scheme is slightly further away but within the boost
        dist = [0.70, 0.70 + STATE_BOOST / 2, 1.5, 0.75, 1.5]
        hits = filter_and_rank(dist, self.ids, SCHEMES, state="rajasthan")
        self.assertEqual(names(hits)[0], "Rajasthan scholarship")
        # Returned distances stay the raw ones
        self.assertAlmostEqual(hits[0][1], 0.70 + STATE_BOOST / 2)

    def test_no_boost_when_central_only(self):
        dist = [0.70, 0.71, 1.5, 0.75, 1.5]
        hits = filter_and_rank(dist, self.ids, SCHEMES, state="rajasthan", type_="central")
        self.assertEqual(names(hits), ["Central scholarship", "Central crop cover"])

    def test_limit_and_bad_ids(self):
        hits = filter_and_rank([0.1, 0.2, 0.3], [-1, 99, 2], SCHEMES, limit=1)
        self.assertEqual(names(hits), ["Bihar startup"])


if __name__ == "__main__":
    unittest.main()
