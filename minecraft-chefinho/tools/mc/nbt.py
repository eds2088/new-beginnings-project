"""Minimal little-endian NBT (Bedrock) writer/reader.

Python values are mapped with explicit wrapper types so the output is exact:
  Byte(v) Short(v) Int(v) Long(v) Float(v) Double(v)  -> numeric tags
  str -> TAG_String, dict -> TAG_Compound, List(tag_id, items) -> TAG_List
  bool -> TAG_Byte, bare int -> TAG_Int, bare float -> TAG_Float
"""
import struct

TAG_END, TAG_BYTE, TAG_SHORT, TAG_INT, TAG_LONG, TAG_FLOAT, TAG_DOUBLE = range(7)
TAG_BYTE_ARRAY, TAG_STRING, TAG_LIST, TAG_COMPOUND, TAG_INT_ARRAY = 7, 8, 9, 10, 11


class _Num:
    tag = None
    fmt = None

    def __init__(self, v):
        self.v = v

    def __repr__(self):
        return f"{type(self).__name__}({self.v})"

    def __eq__(self, o):
        return type(o) is type(self) and o.v == self.v

    def __hash__(self):
        return hash((type(self).__name__, self.v))


class Byte(_Num):
    tag, fmt = TAG_BYTE, "<b"


class Short(_Num):
    tag, fmt = TAG_SHORT, "<h"


class Int(_Num):
    tag, fmt = TAG_INT, "<i"


class Long(_Num):
    tag, fmt = TAG_LONG, "<q"


class Float(_Num):
    tag, fmt = TAG_FLOAT, "<f"


class Double(_Num):
    tag, fmt = TAG_DOUBLE, "<d"


class List:
    def __init__(self, tag, items):
        self.tag_id = tag
        self.items = list(items)


def _tag_of(v):
    if isinstance(v, _Num):
        return v.tag
    if isinstance(v, bool):
        return TAG_BYTE
    if isinstance(v, int):
        return TAG_INT
    if isinstance(v, float):
        return TAG_FLOAT
    if isinstance(v, str):
        return TAG_STRING
    if isinstance(v, dict):
        return TAG_COMPOUND
    if isinstance(v, List):
        return TAG_LIST
    raise TypeError(f"unsupported NBT value {v!r}")


def _wstr(s):
    b = s.encode("utf-8")
    return struct.pack("<H", len(b)) + b


def _payload(v):
    if isinstance(v, _Num):
        return struct.pack(v.fmt, v.v)
    if isinstance(v, bool):
        return struct.pack("<b", 1 if v else 0)
    if isinstance(v, int):
        return struct.pack("<i", v)
    if isinstance(v, float):
        return struct.pack("<f", v)
    if isinstance(v, str):
        return _wstr(v)
    if isinstance(v, dict):
        out = []
        for k, val in v.items():
            out.append(bytes([_tag_of(val)]) + _wstr(k) + _payload(val))
        out.append(b"\x00")
        return b"".join(out)
    if isinstance(v, List):
        tag = v.tag_id if v.items else TAG_END
        return bytes([tag]) + struct.pack("<i", len(v.items)) + b"".join(_payload(i) for i in v.items)
    raise TypeError(v)


def dumps(root, name=""):
    """Serialise a root compound (dict) as a named tag."""
    return bytes([TAG_COMPOUND]) + _wstr(name) + _payload(root)


# ---------------------------------------------------------------- reader
class _R:
    def __init__(self, b, pos=0):
        self.b, self.p = b, pos

    def u(self, fmt):
        n = struct.calcsize(fmt)
        v = struct.unpack_from(fmt, self.b, self.p)[0]
        self.p += n
        return v

    def s(self):
        n = self.u("<H")
        v = self.b[self.p:self.p + n].decode("utf-8")
        self.p += n
        return v


def _read(r, tag):
    if tag == TAG_BYTE:
        return Byte(r.u("<b"))
    if tag == TAG_SHORT:
        return Short(r.u("<h"))
    if tag == TAG_INT:
        return Int(r.u("<i"))
    if tag == TAG_LONG:
        return Long(r.u("<q"))
    if tag == TAG_FLOAT:
        return Float(r.u("<f"))
    if tag == TAG_DOUBLE:
        return Double(r.u("<d"))
    if tag == TAG_STRING:
        return r.s()
    if tag == TAG_LIST:
        t = r.u("<B")
        n = r.u("<i")
        return List(t, [_read(r, t) for _ in range(n)])
    if tag == TAG_COMPOUND:
        d = {}
        while True:
            t = r.u("<B")
            if t == TAG_END:
                return d
            k = r.s()
            d[k] = _read(r, t)
    if tag == TAG_BYTE_ARRAY:
        n = r.u("<i")
        v = r.b[r.p:r.p + n]
        r.p += n
        return v
    if tag == TAG_INT_ARRAY:
        n = r.u("<i")
        return [r.u("<i") for _ in range(n)]
    raise ValueError(f"bad tag {tag}")


def loads(b, pos=0):
    """Parse one named root tag. Returns (name, value, end_pos)."""
    r = _R(b, pos)
    t = r.u("<B")
    name = r.s()
    return name, _read(r, t), r.p
