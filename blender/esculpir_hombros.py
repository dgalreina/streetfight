"""
El hombro por detrás, con el brazo bajado: donde se junta con la espalda y el tríceps la carne se hundía en un hoyo (lo señaló el 29-12-2026).
Lo guarda en cuerpo/hombros.npz, que carga luchador.py: va en la forma de reposo, y las de levantar el brazo lo deshacen.

    python blender/esculpir_hombros.py quieto.json anda.json blender/cuerpo/hombros.npz     (necesita numpy y scipy; no es de Blender)

Las posturas se sacan de un modelo hecho con hombros.npz a cero: si no, se sumaría dos veces. Cada una sale del juego con los brazos bajados: del cuerpo, `P`, `I`, `si`, `sw`, `nombres`, la matriz de cada hueso (`B`, la que mueve la
piel, y `BW`, dónde está); y de la camiseta, lo mismo, para no tocar lo que la roza. Ya posada, la carne de alrededor del hoyo se tensa como una
tela, solo hacia fuera, y encima va la bola del hombro. Lo que se ha movido se lleva al reposo.
"""
import json,sys
import numpy as np,scipy.sparse as sp
from scipy.spatial import cKDTree
SUBE=.08
# Desde el hombro: cuánto baja, hacia atrás y hacia fuera, el centro de lo que se tensa y su tamaño; y lo mismo para la bola, con lo que sale.
TENSA=dict(centro=(.085,.055,-.005),mide=(.105,.085,.09),veces=1600)
BOLA=dict(centro=(.045,.06,.012),mide=(.06,.05,.055),sale=.005)
# Y lo que le faltaba de carne donde estaba el hoyo: el borde de abajo de la bola, la axila y el arranque del tríceps, seguidos.
CARNE=dict(mide=.045,sale=.010)
CAMISETA=(.004,.03)
suave=lambda a,b,x:(lambda k:k*k*(3-2*k))(np.clip((x-a)/(b-a),0,1))
def posar(d):
    B=np.array(d['B']).reshape(-1,4,4).transpose(0,2,1);P=np.array(d['P']).reshape(-1,3);si=np.array(d['si'],int).reshape(-1,4);sw=np.array(d['sw']).reshape(-1,4);sw=sw/sw.sum(1,keepdims=True)
    M=np.einsum('vk,vkab->vab',sw,B[si]);D=0
    if d.get('G'):D=np.tensordot(np.array(d['inf']),np.array(d['G']).reshape(len(d['G']),-1,3),1)
    return P,M,np.einsum('vab,vb->va',M[:,:3,:3],P+D)+M[:,:3,3]
def normales(Y,F):
    c=np.cross(Y[F[:,1]]-Y[F[:,0]],Y[F[:,2]]-Y[F[:,0]]);N=np.zeros_like(Y)
    for k in range(3):np.add.at(N,F[:,k],c)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
def hacer(f):
    t=json.load(open(f));d=t['cuerpo'];nom=d['nombres'];BW=np.array(d['BW']).reshape(-1,4,4).transpose(0,2,1)
    P,M,Y=posar(d);I=np.array(d['I']).reshape(-1,3)
    _,u,inv=np.unique(np.round(P*5000).astype(int),axis=0,return_index=True,return_inverse=True);inv=inv.ravel();F=inv[I];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]
    X,Y,M=P[u],Y[u],M[u,:3,:3];n=len(X);E=np.unique(np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1),axis=0)
    G=sp.coo_matrix((np.ones(2*len(E)),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),(n,n)).tocsr();G=sp.diags(1/np.maximum(np.asarray(G.sum(1)).ravel(),1))@G
    tela=cKDTree(posar(t['camiseta'])[2]);roza=tela.query(Y)[0];pecho=BW[nom.index('pecho')][:3,:3];sale={}
    for s,g in(('i',1),('d',-1)):
        h=BW[nom.index('brazo_'+s)][:3,3];ejes=np.stack([(0,-1,0),-pecho[:,2]*(1,0,1),pecho[:,0]*g*(1,0,1)]);ejes/=np.linalg.norm(ejes,axis=1,keepdims=True);q=(Y-h)@ejes.T
        w=1-suave(.55,1.0,np.linalg.norm((q-TENSA['centro'])/TENSA['mide'],axis=1)/1.0)
        w*=suave(*CAMISETA,roza)
        for _ in range(6):w=np.minimum(w,.3*w+.7*(G@w))
        Z=Y.copy()
        for _ in range(TENSA['veces']):Z=Z+(w*.7)[:,None]*(G@Z-Z)
        NZ=normales(Z,F)
        for _ in range(12):NZ=NZ+.6*(G@NZ-NZ)
        NZ/=np.linalg.norm(NZ,axis=1,keepdims=True)
        hondo=((Z-Y)*NZ).sum(1);pon=suave(-.002,.002,hondo)
        for _ in range(4):pon=.4*pon+.6*(G@pon)
        b=np.exp(-(((q-BOLA['centro'])/BOLA['mide'])**2).sum(1))*suave(*CAMISETA,roza)*suave(-.2,.4,(NZ@ejes.T)[:,1])
        k=np.maximum(hondo,0)**2*w;foso=(k[:,None]*q).sum(0)/k.sum();print('   el hoyo, a',foso.round(3))
        c=np.exp(-((np.linalg.norm(q-foso,axis=1)/CARNE['mide'])**2))*suave(*CAMISETA,roza)
        hacia=(k[:,None]*NZ).sum(0);hacia/=np.linalg.norm(hacia)      # todo a una: si cada lado sale por su cuenta, el pliegue se cierra
        dY=(Z-Y)*pon[:,None]+NZ*(BOLA['sale']*b)[:,None]+hacia*(CARNE['sale']*c)[:,None]
        # Lo que quede de pliegue, abierto y liso.
        V=Y+dY
        for _ in range(140):V=V+(c*.6)[:,None]*(G@V-V)
        dY=V-Y
        for _ in range(3):dY=.5*dY+.5*(G@dY)
        dY*=suave(0,.012,roza)[:,None]
        print(f[-14:],s,'hoyo de',(hondo.max()*1000).round(1),'mm; mueve',(np.linalg.norm(dY,axis=1).max()*1000).round(1),'puntos',(np.linalg.norm(dY,axis=1)>5e-4).sum())
        sale[s]=np.einsum('vab,vb->va',np.linalg.inv(M),dY)
    return X-[0,SUBE,0],F,inv,sale
if __name__=='__main__':
    todas=[hacer(f) for f in sys.argv[1:-1]];X=todas[0][0]
    sale={'hombro_'+s:np.mean([t[3][s] for t in todas],0) for s in 'id'}
    for v in sale.values():v[np.linalg.norm(v,axis=1)<2e-5]=0
    np.savez_compressed(sys.argv[-1],X=X.astype(np.float32),**{k:v.astype(np.float32) for k,v in sale.items()})
