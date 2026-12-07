import gzip,json,struct,numpy as np
def load(f):
    b=gzip.decompress(open(f,'rb').read()); assert b[:4]==b'MHP1'
    n=struct.unpack('<I',b[4:8])[0]; j=json.loads(b[8:8+n]); base=8+n
    # align?
    arr={}
    for a in j.get('arrays',[]):
        dt={'Uint32Array':np.uint32,'Float32Array':np.float32,'Uint16Array':np.uint16,'Uint8Array':np.uint8,'Int32Array':np.int32,'Int16Array':np.int16,'Int8Array':np.int8}[a['type']]
        arr[a['name']]=(a,dt)
    return j,b,base,arr
def get(pk,name):
    j,b,base,arr=pk; a,dt=arr[name]; 
    return np.frombuffer(b,dtype=dt,count=a['length'],offset=base+a['offset'])
