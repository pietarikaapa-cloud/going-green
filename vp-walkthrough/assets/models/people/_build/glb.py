import json,struct,numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def read(fn):
    b=open(fn,'rb').read(); l=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+l])
    off=20+l; bl=struct.unpack('<I',b[off:off+4])[0]; bin_=b[off+8:off+8+bl]
    def acc(i):
        a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; n=NC[a['type']]
        o=bv.get('byteOffset',0)+a.get('byteOffset',0); dt=CT[a['componentType']]
        stride=bv.get('byteStride')
        if stride and stride!=n*np.dtype(dt).itemsize:
            raw=np.frombuffer(bin_,dtype=np.uint8,count=stride*a['count'],offset=o).reshape(a['count'],stride)
            arr=raw[:,:n*np.dtype(dt).itemsize].copy().view(dt)
        else: arr=np.frombuffer(bin_,dtype=dt,count=a['count']*n,offset=o)
        return arr.reshape(a['count'],n) if n>1 else arr
    return j,acc
