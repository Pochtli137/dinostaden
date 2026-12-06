"""The pilot's viewpoints and the game camera: one source for Blender, the Google page and the Mapillary reference photos.

    python3 -I tools/pilot/views.py      # writes tools/pilot/views.json

Local frame: metres, x east, y north, z up, origin 59.32501 N 18.07079 E (the centre of Stortorget). Conversion is the
WGS84 local tangent plane at the origin: x = dlon * N * cos(lat0), y = dlat * M, with N and M the prime-vertical and
meridian radii at lat0 (error well under 1 cm inside Stadsholmen).

Game camera: 7 m behind the hero's feet horizontally, 4.5 m above them, aimed 1.2 m above them, 50° vertical field of
view, 16:9. Its top edge is then 0.24° below the horizon, so nothing higher than the camera (4.5 m) is ever in frame.
`near` stands in for the game's dither hole: where the camera sits inside a house, everything nearer is cut away in
both renderers. Heading = compass direction the hero faces (0 north, 90 east).
"""
import json
import math
import os

LAT0, LON0 = 59.32501, 18.07079
_A, _E2 = 6378137.0, 6.69437999014e-3
_P0 = math.radians(LAT0)
_N = _A / math.sqrt(1 - _E2 * math.sin(_P0) ** 2)
_M = _A * (1 - _E2) / (1 - _E2 * math.sin(_P0) ** 2) ** 1.5

CAM = dict(back=7.0, up=4.5, look_z=1.2, vfov=50.0)

VIEWS = {
    # on the square, 12 m in front of Stortorget 18 (Seyfridtzska huset). The row 14-22 stands on the WEST side of the
    # square and faces east (OSM address nodes 18 and 20), so the hero looks WSW, square to the row.
    'stortorget': dict(title='Stortorget, mot raden 14 till 22 (Schantzska och Seyfridtzska huset)',
                       hero=(-16.0, 3.2), heading=251.8, near=0.1),
    # mid-street on Västerlånggatan between nos 29 and 35 (centred between the OSM footprints), looking SSE along it
    'vasterlanggatan': dict(title='Västerlånggatan, mitt i gatan mot sydsydost',
                            hero=(-80.53, -3.03), heading=154.3, near=0.1),
    # at the mouth of Mårten Trotzigs gränd, 2.5 m in from the Västerlånggatan junction node, looking up the alley.
    # The camera lands 2 m inside the house across Västerlånggatan; near = 4 m removes that wall. The ground in frame
    # starts 5.3 m from the camera, so nothing else is cut.
    'trotzig': dict(title='Mynningen av Mårten Trotzigs gränd, upp i gränden',
                    hero=(107.05, -239.14), heading=17.7, near=4.0),
    # extra, NOT the game camera: the camera stays where it is for 'stortorget' but aims at the gables 12 m up
    'stortorget_upp': dict(title='Extra: samma kameraplats som Stortorget, riktad mot gavlarna (inte spelkameran)',
                           hero=(-16.0, 3.2), heading=251.8, near=0.1, look_at=(-27.4, -0.5, 12.0), extra=True,
                           base='stortorget'),
}


def ll2xy(lat, lon):
    return (math.radians(lon - LON0) * _N * math.cos(_P0), math.radians(lat - LAT0) * _M)


def xy2ll(x, y):
    return (LAT0 + math.degrees(y / _M), LON0 + math.degrees(x / (_N * math.cos(_P0))))


def as_json():
    out = []
    for name, v in VIEWS.items():
        lat, lon = xy2ll(*v['hero'])
        rec = dict(name=name, title=v['title'], lat=round(lat, 8), lon=round(lon, 8), heading=v['heading'],
                   back=CAM['back'], up=CAM['up'], lookZ=CAM['look_z'], vfov=CAM['vfov'], near=v['near'],
                   extra=bool(v.get('extra')), heroLocal=list(v['hero']))
        if v.get('look_at'):
            x, y, z = v['look_at']
            llat, llon = xy2ll(x, y)
            rec['lookAt'] = dict(lat=round(llat, 8), lon=round(llon, 8), aboveHero=z)
        out.append(rec)
    return dict(origin=dict(lat=LAT0, lon=LON0), camera=CAM, views=out)


def write(path=None):
    path = path or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'views.json')
    json.dump(as_json(), open(path, 'w'), indent=1, ensure_ascii=False)
    return path


if __name__ == '__main__':
    print(write())
