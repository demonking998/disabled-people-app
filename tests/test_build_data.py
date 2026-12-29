"""Run with: python3 -m unittest discover tests"""
import os, sys, unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))
try:
    from build_data import wanted  # noqa: E402  (needs: pip install osmium)
except ImportError:
    wanted = None


@unittest.skipIf(wanted is None, 'osmium is not installed')
class Wanted(unittest.TestCase):
    """Which OpenStreetMap records go into the app's built-in data (keep in step with classify.js)."""

    def test_shopmobility_without_wheelchair_tag(self):
        self.assertTrue(wanted({'name': 'Gloucester Shopmobility', 'shop': 'mobility'}))

    def test_radar_and_changing_places_tags(self):
        self.assertTrue(wanted({'amenity': 'toilets', 'access': 'private', 'centralkey': 'nks'}))
        self.assertTrue(wanted({'amenity': 'toilets', 'access': 'private', 'radar_key_needed': 'yes'}))
        self.assertTrue(wanted({'changing_table:adult': 'yes'}))

    def test_venue_without_access_info_left_out(self):
        self.assertFalse(wanted({'name': 'Corner Cafe', 'amenity': 'cafe'}))
        self.assertFalse(wanted({'name': 'Corner Cafe', 'amenity': 'cafe', 'wheelchair': 'no'}))


if __name__ == '__main__':
    unittest.main()
