"""Run with: python3 -m unittest discover tests"""
import datetime, io, os, sys, unittest, zipfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))
from build_transit import build  # noqa: E402

MONDAY = datetime.date(2026, 12, 7)
FILES = {
    'calendar.txt': 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n'
                    'monthu,1,1,1,1,0,0,0,20260101,20271231\n'
                    'fri,0,0,0,0,1,0,0,20260101,20271231\n'
                    'sat,0,0,0,0,0,1,0,20260101,20271231\n'
                    'sun,0,0,0,0,0,0,1,20260101,20271231\n',
    'calendar_dates.txt': 'service_id,date,exception_type\n',
    'routes.txt': 'route_id,agency_id,route_short_name,route_long_name,route_type\nr1,a,1,,3\nr2,a,2,,3\nn1,a,N1,,3\nn2,a,N2,,3\n',
    'trips.txt': 'route_id,service_id,trip_id\nr1,monthu,late\nr2,fri,market\nn1,fri,night1\nn1,fri,night2\nr1,sat,early\nr1,sun,sunlate\nr1,sun,sunearly\nn2,fri,latefri\n',
    'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type\n'
                      'late,06:10:00,06:10:00,A,1,0\n'
                      'late,25:11:00,25:11:00,A,2,0\n'      # an ordinary last journey at 01:11
                      'market,09:30:00,09:30:00,B,1,0\n'    # a Friday-only bus
                      'night1,26:30:00,26:30:00,C,1,0\n'   # Friday night 02:30, written as 26:30
                      'night2,03:30:00,03:30:00,C,1,0\n'   # Friday night 03:30, written as 03:30 (London style)
                      'early,01:30:00,01:30:00,D,1,0\n'    # listed under Saturday: Saturday night's last bus
                      'sunlate,23:26:00,23:26:00,E,1,0\n'
                      'sunearly,03:45:00,03:45:00,E,1,0\n'
                      'latefri,26:15:00,26:15:00,F,1,0\n',   # 26:15 is plainly Friday night: the last bus  # a stray early journey: not the last bus
    'stops.txt': 'stop_id,stop_name,stop_lat,stop_lon\nA,Late stop,51.5,-0.1\nB,Market stop,52.0,-1.0\nC,Night stop,53.0,-1.5\nD,Early stop,54.0,-1.5\nE,Sunday stop,55.0,-1.5\nF,Late Friday stop,56.0,-1.5\n',
}


def gtfs():
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        for name, text in FILES.items():
            z.writestr(name, text)
    return zipfile.ZipFile(buf)


class BuildTransit(unittest.TestCase):
    def setUp(self):
        self.res = build(gtfs(), MONDAY)

    def times(self, stop):   # [Mon-Thu first, last, Fri first, last, Sat first, last, Sun first, last]
        return self.res[stop][5:]

    def test_late_last_journey_is_not_all_night(self):
        self.assertEqual(self.times('A')[:2], [370, 1511])   # 06:10 to 01:11

    def test_friday_only_bus_shows_on_friday(self):
        self.assertEqual(self.times('B'), [-1, -1, 570, 570, -1, -1, -1, -1])

    def test_real_night_route_is_all_night_on_the_right_night(self):
        self.assertEqual(self.times('C')[2:6], [-2, -2, -1, -1])   # Friday night, not Saturday

    def test_after_midnight_counts_for_the_evening_it_is_listed_under(self):
        self.assertEqual(self.times('D')[4:6], [1530, 1530])

    def test_stray_early_morning_journey_is_not_the_last_bus(self):
        self.assertEqual(self.times('E')[6:8], [1406, 1406])   # 23:26, not 03:45

    def test_written_after_24_counts_as_the_last_bus(self):
        self.assertEqual(self.times('F')[2:4], [1575, 1575])   # Friday 02:15


if __name__ == '__main__':
    unittest.main()
