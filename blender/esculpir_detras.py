"""
Los músculos del brazo en alto, también por detrás: esculpir_victoria.py solo mira desde la cámara de la celebración, y la otra cara se quedaba lisa.

    python blender/esculpir_detras.py celebrando.json victoria-de-frente.npz blender/cuerpo/victoria.npz     (numpy y scipy; no es de Blender)

`celebrando.json`: la malla del cuerpo en mitad de la celebración, sacada del juego: en reposo (`B`), posada (`W`), triángulos (`I`), huesos y pesos
(`si`, `sw`, `nombres`), la matriz de cada hueso (`H`), dónde está cada uno (`sitio`) y la cámara (`ojo`). Lo que se ve desde ella no se toca.
Se lanza siempre después de esculpir_victoria.py, sobre lo que este hace.
"""
import sys,json,numpy as np,scipy.sparse as sp
from scipy.spatial import cKDTree
SUBE=.08
d=json.load(open(sys.argv[1]));q=dict(np.load(sys.argv[2]));a=lambda k,n:np.array(d[k],float).reshape(-1,n)
B,W,I,si,sw=a('B',3)-[0,SUBE,0],a('W',3),a('I',3).astype(int),a('si',4).astype(int),a('sw',4);ojo=np.array(d['ojo'])
_,u,inv=np.unique(np.round(B*5000).astype(int),axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
F=inv[I];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])];Y=W[u];X=B[u];n=len(X)
HH=np.array([np.array(d['H'][k]).reshape(4,4).T for k in d['nombres']]);M=np.einsum('vk,vkab->vab',sw[u],HH[si[u]])[:,:3,:3]
E=np.unique(np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1),axis=0)
G=sp.coo_matrix((np.ones(2*len(E)),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),(n,n)).tocsr();G=sp.diags(1/np.maximum(np.asarray(G.sum(1)).ravel(),1))@G
def norm(Y):
    c=np.cross(Y[F[:,1]]-Y[F[:,0]],Y[F[:,2]]-Y[F[:,0]]);N=np.zeros_like(Y)
    for k in range(3):np.add.at(N,F[:,k],c)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
suave=lambda a,b,x:(lambda k:k*k*(3-2*k))(np.clip((x-a)/(b-a),0,1))
nom=d['nombres'];peso=lambda f:np.where(np.isin(si[u],[k for k,s in enumerate(nom) if f(s)]),sw[u],0).sum(1)
brazo=peso(lambda s:s.endswith('_d') and s.startswith('brazo'));ante=peso(lambda s:s.endswith('_d') and s.startswith(('antebrazo','mano','dedo')))
hom,cod,man=(np.array(d['sitio'][k]) for k in('brazo_d','antebrazo_d','mano_d'));eje=cod-hom;LA=np.linalg.norm(eje);eje/=LA
flex=man-cod;flex-=eje*(flex@eje);flex/=np.linalg.norm(flex)      # hacia donde dobla el codo: el lado del bíceps
v=ojo-(hom+cod)/2;v/=np.linalg.norm(v);tras=-(v-eje*(v@eje));lat=np.cross(eje,flex);lat*=np.sign(lat@tras)      # hacia atrás de la vista
def sitio(Y):
    r=Y-hom;return r@eje/LA,np.degrees(np.arctan2(r@lat,r@flex))
t,fi=sitio(Y);print('largo',LA.round(3),'lat hacia atrás',(lat@tras/np.linalg.norm(tras)).round(2),'flex hacia arriba',flex[1].round(2),'lat arriba',lat[1].round(2))
N=norm(Y);v_=ojo-Y;v_/=np.linalg.norm(v_,axis=1,keepdims=True);frente=(N*v_).sum(1)
for _ in range(6):frente=.4*frente+.6*(G@frente)
# Dónde se puede tocar: lo que la cámara de la celebración no ve.
libre=(1-suave(-.18,.05,frente))*suave(-.30,-.02,t)*(1-suave(.86,1.04,t))*np.clip(1.6*(brazo+.0),0,1)*(1-suave(.05,.5,ante))*(X[:,0]*np.sign(X[brazo>.9,0].mean())>.08)
for _ in range(8):libre=np.minimum(libre,.3*libre+.7*(G@libre))
Z=Y.copy();lija=suave(0,.6,libre)
for _ in range(45):Z=Z+(lija*.55)[:,None]*(G@Z-Z)                      # primero, sin el escalón que traía
da=lambda x,c:(x-c+180)%360-180
def monte(c_t,c_f,s_t,s_f):return np.exp(-((t-c_t)/s_t)**2-(da(fi,c_f)/s_f)**2)
def surco(pts,an):
    """Raya entre dos músculos, por puntos (a lo largo, ángulo); el ancho, en metros."""
    R=.055;p=np.stack([t*LA,np.radians(fi)*R],1);P=np.array([(x*LA,np.radians(y)*R) for x,y in pts]);best=np.full(n,9.)
    for a_,b_ in zip(P[:-1],P[1:]):
        ab=b_-a_;h=np.clip(((p-a_)@ab)/(ab@ab),0,1);best=np.minimum(best,np.linalg.norm(p-a_-h[:,None]*ab,axis=1))
    return np.exp(-(best/an)**2)
MUSCULOS=json.loads(sys.argv[4]) if len(sys.argv)>4 and sys.argv[4] else dict(
    montes=[(.63,12,.20,44,.0160),(.40,104,.20,30,.0070),(.38,158,.24,30,.0065),(.04,68,.16,36,.0060)],
    surcos=[([(.40,60),(.62,62),(.86,66)],.0115,-.0075),([(.24,132),(.45,131),(.64,127)],.011,-.0055),([(.12,18),(.24,42),(.33,64),(.20,92),(.06,120)],.014,-.0055),([(.66,100),(.84,110)],.020,-.0040)])
alto=np.zeros(n)
for ct,cf,st,sf,h in MUSCULOS['montes']:alto+=h*monte(ct,cf,st,sf)
for p,an,h in MUSCULOS['surcos']:alto+=h*surco(p,an)
alto*=libre
for _ in range(5):alto=.5*alto+.5*(G@alto)
NZ=norm(Z)
for _ in range(10):NZ=NZ+.6*(G@NZ-NZ)
NZ/=np.linalg.norm(NZ,axis=1,keepdims=True);Z=Z+NZ*alto[:,None]
dY=Z-Y;print('mueve',(np.linalg.norm(dY,axis=1).max()*1000).round(1),'mm; de frente',(np.linalg.norm(dY[frente>.05],axis=1).max()*1000).round(2))
e,k=cKDTree(X).query(q['X']);iM=np.linalg.inv(M)
nr=np.einsum('vab,vb->va',iM,norm(Z))
for _ in range(9):nr=nr+.6*(G@nr-nr)
nr/=np.linalg.norm(nr,axis=1,keepdims=True)
mD=np.einsum('vab,vb->va',iM,dY)[k];w=np.clip(suave(0,.25,lija)[k],0,1)[:,None]
q['D']=(q['D']+mD).astype(np.float32);L=q['L'];tiene=np.linalg.norm(L,axis=1,keepdims=True)>.5;L=np.where(tiene,L*(1-w)+nr[k]*w,L);L/=np.maximum(np.linalg.norm(L,axis=1,keepdims=True),1e-9);q['L']=np.where(tiene,L,0).astype(np.float32)
np.savez_compressed(sys.argv[3],**q)
if len(sys.argv)>5:np.savez(sys.argv[5],Y=Y,Z=Z,F=F,ojo=ojo,hom=hom,cod=cod,t=t,fi=fi,libre=libre)
