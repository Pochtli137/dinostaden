"""Download the recorded sources for the pedestrians' sounds (screams, playground shrieks, street murmur) from
Wikimedia Commons, through fetch.py: same licence whitelist, same sources.json (title, author, licence, page
URL), which build.py copies into the sfx manifest credits.

Run:  python3 -I tools/audio/sfx/fetch_people.py
Out:  src_assets/sfx_20261028/commons/*  and  .../commons/sources.json
"""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import fetch  # noqa: E402

TITLES = [
    # screams: a woman's, a man's, children shrieking in a playground
    "File:UncleSigmund - ahhh (cc0) (freesound).mp3",
    "File:NOW screaming.ogg",
    "File:Scream-c.wav",
    "File:Scream-d.wav",
    "File:Scream-e.wav",
    "File:VOXScrm Man eaten by alligator; screams (Wilhelm CS USC).wav",
    "File:Douzen kids on playground.ogg",
    # murmur of people talking
    "File:Restaurant ambience.ogg",
    "File:Festival concert people crowd.ogg",
]

if __name__ == "__main__":
    fetch.TITLES = TITLES
    fetch.main()
