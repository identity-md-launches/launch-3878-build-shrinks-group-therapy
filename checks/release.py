"""Independently check a generated release (Python 3 standard library)."""
import base64
import hashlib
import io
import json
import struct
import sys
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from pathlib import Path


def read_exact(stream, length):
    data = stream.read(length)
    if len(data) != length:
        raise ValueError("Truncated archive")
    return data


def varint(stream):
    result = 0
    for shift in range(0, 35, 7):
        part = read_exact(stream, 1)[0]
        result |= (part & 127) << shift
        if part < 128:
            return result
    raise ValueError("Oversize integer")


def section(stream):
    return read_exact(stream, varint(stream))


def digest(data):
    return hashlib.sha256(data).digest()


def verify_car(directory, expected):
    # Only the generator's single root / flat UnixFS / raw leaf layout.
    names = sorted(path.name for path in directory.iterdir())
    with directory.with_suffix('.car').open('rb') as archive:
        header = io.BytesIO(section(archive))
        assert header.read(13) == b'\xa2\x65roots\x81\xd8\x2a\x58\x25\x00'
        cid = read_exact(header, 36)
        assert header.read() == b'\x67version\x01'
        assert 'b' + base64.b32encode(cid).decode().lower().rstrip('=') == expected
        block = section(archive)
        assert block[:36] == cid == bytes.fromhex('01701220') + digest(block[36:])
        directory_block = io.BytesIO(block[36:])
        seen = set()
        for filename in names:
            assert varint(directory_block) == 18
            link = io.BytesIO(section(directory_block))
            assert varint(link) == 10
            raw_cid = section(link)
            assert varint(link) == 18
            assert section(link).decode() == filename
            assert varint(link) == 24
            file_data = (directory / filename).read_bytes()
            assert varint(link) == len(file_data) and link.read() == b''
            assert raw_cid == bytes.fromhex('01551220') + digest(file_data)
            if raw_cid not in seen:
                assert section(archive) == raw_cid + file_data
                seen.add(raw_cid)
        assert directory_block.read() == bytes.fromhex('0a020801')
        assert not archive.read(1)
    print('Verified', len(names), 'entries in', directory.name, expected)


def load(path):
    return json.loads(path.read_bytes())


def verify(directory):
    report = load(directory / 'rarity.json')
    metadata = directory / 'metadata'
    images = directory / 'images'
    vectors = directory / 'svg'
    verify_car(images, report['imageCID'])
    verify_car(metadata, report['metadataCID'])
    assert len(list(images.iterdir())) == 1002
    assert len(list(metadata.iterdir())) == 1001
    assert len(list(vectors.iterdir())) == 1000
    assert report['baseURI'] == 'ipfs://' + report['metadataCID'] + '/'
    assert report['contractURI'] == report['baseURI'] + 'collection.json'
    prefix = 'ipfs://' + report['imageCID'] + '/'
    collection = load(metadata / 'collection.json')
    assert collection['image'] == prefix + 'cover.png'
    assert collection['banner_image'] == prefix + 'banner.png'
    assert collection['description'] and collection['name']
    counts = defaultdict(Counter)
    png_hashes, svg_hashes, combos = set(), set(), set()
    for token in range(1, 1001):
        png = (images / f'{token}.png').read_bytes()
        assert png[:8] == b'\x89PNG\r\n\x1a\n' and struct.unpack('>II', png[16:24]) == (1024, 1024)
        png_hashes.add(digest(png))
        svg = (vectors / f'{token}.svg').read_bytes()
        xml = ET.fromstring(svg)
        assert xml.attrib['viewBox'] == '0 0 512 512'
        assert xml.attrib['width'] == xml.attrib['height'] == '1024'
        svg_hashes.add(digest(svg))
        item = load(metadata / f'{token}.json')
        assert item['image'] == prefix + str(token) + '.png'
        assert item['description'] and f'#{token} ' in item['name']
        attrs = {a['trait_type']: a['value'] for a in item['attributes']}
        assert len(attrs) == len(item['attributes']) and attrs.keys() == report['traits'].keys()
        combos.add(tuple(sorted(attrs.items())))
        for attr in item['attributes']:
            key, value = attr['trait_type'], attr['value']
            counts[key][value] += 1
            assert attr['rarity'] == report['traits'][key][value]['rarity']
    assert len(counts['Archetype']) == 12
    for trait, table in report['traits'].items():
        assert table == {key: {'count': n, 'rarity': n / 10} for key, n in counts[trait].items()}
    assert len(png_hashes) == len(svg_hashes) == len(combos) == report['size'] == 1000
    print('Verified 1,000 distinct trait sets, SVGs and PNGs, metadata links and all trait frequencies.')


if __name__ == '__main__':
    if not __debug__:
        sys.exit('Enable Python assertions to run these checks.')
    verify(Path(sys.argv[1] if len(sys.argv) > 1 else 'edition'))
