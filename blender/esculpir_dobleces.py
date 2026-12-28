"""
Lo que hay que corregir en los pliegues al doblar el codo y al levantar el brazo: lo guarda en cuerpo/dobleces.npz, que carga luchador.py.

    python blender/esculpir_dobleces.py codo.json brazo.json blender/cuerpo/dobleces.npz     (necesita numpy y scipy; no es de Blender)

Cada postura se saca del juego como la de esculpir_victoria.py, y además `G` y `inf`: lo que mueve cada músculo y cuánto lo está. En la
primera, los dos codos van doblados; en la segunda, los dos brazos en alto. Ya posada, la carne del pliegue se estira hasta quedar lisa, y lo
que se ha movido se lleva al reposo.
"""
import json,sys
import numpy as np,scipy.sparse as sp
def lee(f):
    d=json.load(open(f));nom=d['nombres'];B,BW=(np.array(d[k]).reshape(-1,4,4).transpose(0,2,1) for k in 'BW')
    P,I=np.array(d['P']).reshape(-1,3),np.array(d['I']).reshape(-1,3);si,sw=np.array(d['si'],int).reshape(-1,4),np.array(d['sw']).reshape(-1,4);sw/=sw.sum(1,keepdims=True)
    _,u,inv=np.unique(np.round(P*5000).astype(int),axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
    F=inv[I];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])];X=P[u];W=np.zeros((len(X),len(nom)))
    for k in range(4):np.add.at(W,(np.arange(len(X)),si[u,k]),sw[u,k])
    M=np.einsum('vj,jab->vab',W,B);D=np.tensordot(np.array(d['inf']),np.array(d['G']).reshape(len(d['G']),-1,3)[:,u],1)
    return nom,BW,X,F,W,M,np.einsum('vab,vb->va',M[:,:3,:3],X+D)+M[:,:3,3]
suave=lambda a,b,x:(lambda k:k*k*(3-2*k))(np.clip((x-a)/(b-a),0,1))
def vecinos(F,X,n):
    E=np.unique(np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1),axis=0);G=sp.coo_matrix((np.ones(2*len(E)),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),(n,n)).tocsr()
    return sp.diags(1/np.maximum(np.asarray(G.sum(1)).ravel(),1))@G
def corrige(Y,G,m,veces):
    """Lisa la carne ya posada."""
    Z=Y
    for _ in range(veces):Z=Z+m[:,None]*.6*(G@Z-Z)
    return Z
def al_reposo(M,d):return np.einsum('vab,vb->va',np.linalg.inv(M[:,:3,:3]),d)
def hacer(codo,brazo):
    sale={}
    nom,BW,X,F,W,M,Y=lee(codo);G=vecinos(F,X,len(X));de=lambda *k:sum(W[:,nom.index(i)] for i in k if i in nom);pos=lambda k:BW[nom.index(k)][:3,3]
    for s in 'id':
        c,h,m_=pos('antebrazo_'+s),pos('brazo_'+s),pos('mano_'+s);a,b=(h-c)/np.linalg.norm(h-c),(m_-c)/np.linalg.norm(m_-c);dentro=(a+b)/np.linalg.norm(a+b)
        suyo=np.clip(1.5*de(*[k for k in nom if k.endswith('_'+s) and k.startswith(('brazo','antebrazo'))]),0,1)
        q=Y-(c+dentro*.030);w=suyo*(1-suave(.04,.1,np.linalg.norm(q,axis=1)))*suave(-.045,.005,(Y-c)@dentro)
        for _ in range(6):w=np.minimum(w,.3*w+.7*(G@w))
        print('codo',s,'grados',np.degrees(np.arccos(a@b)).round(),'puntos',(w>.05).sum());Z=corrige(Y,G,w,VECES[0]);sale['codo_'+s]=al_reposo(M,Z-Y)
    nom,BW,X2,F,W,M,Y=lee(brazo);assert np.abs(X2-X).max()<1e-6
    for s,g in(('i',1),('d',-1)):
        h,c=pos('brazo_'+s),pos('antebrazo_'+s);p=BW[nom.index('pecho')][:3,:3];abajo=-p[:,1];fuera=p[:,0]*g;ax=h+abajo*.075-fuera*.005
        d=np.linalg.norm((Y-ax),axis=1);w=(1-suave(.06,.16,d))*suave(-.06,.0,(Y-h)@abajo+.03)
        for _ in range(6):w=np.minimum(w,.3*w+.7*(G@w))
        print('axila',s,'alza',((c-h)@-abajo/.29).round(2),'puntos',(w>.05).sum());Z=corrige(Y,G,w,VECES[1]);sale['axila_'+s]=al_reposo(M,Z-Y)
    for k,v in sale.items():
        l=np.linalg.norm(v,axis=1);t=.03;v*=np.minimum(1,t/np.maximum(l,1e-9))[:,None];v[l<2e-5]=0;print(k,'mueve',(l.max()*1000).round(1),'mm')
    return X,sale
VECES=(110,75)
if __name__=='__main__':
    X,sale=hacer(sys.argv[1],sys.argv[2]);np.savez_compressed(sys.argv[3],X=X.astype(np.float32),**{k:v.astype(np.float32) for k,v in sale.items()})
