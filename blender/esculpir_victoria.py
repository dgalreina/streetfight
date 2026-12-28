"""
Esculpe el hombro y el brazo derechos para la postura de victoria y lo guarda en cuerpo/victoria.npz, que carga luchador.py.

    python blender/esculpir_victoria.py postura.json blender/cuerpo/victoria.npz     (necesita numpy, scipy y opencv; no es de Blender)

`postura.json` se saca del juego, en mitad de la celebración: nombres de los huesos, `B` (la matriz de cada uno por su inversa de reposo) y `W`
(la suya), vistas desde el muñeco; y de la malla del cuerpo, `P`, `I`, `si` y `sw` (puntos, caras, huesos y pesos). Si cambian la postura
(VICTORIA, en src/muneco.ts) o la malla del cuerpo, hay que volver a sacarla y a esculpir.

El brazo se tuerce unos 100 grados: la piel resbala, pero cada músculo se queda en su sitio. Las medidas de `campo` y `toques` van en metros,
vistas desde la cámara de la celebración: hacia su izquierda, hacia arriba y hacia la cámara.
"""
import os,sys
import json,numpy as np,scipy.sparse as sp
LAMINAS=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','referencias','diseno')   # privadas: no se suben
d=json.load(open(sys.argv[1]));nom=d['nombres'];B=np.array(d['B']).reshape(-1,4,4).transpose(0,2,1);BW=np.array(d['W']).reshape(-1,4,4).transpose(0,2,1)
# Las medidas se tomaron con el pecho aquí: si la postura cambia, se lleva todo a ese sitio y valen igual.
PECHO=np.array([0.91371, -0.10993, 0.39122, 0, 0.14057, 0.98878, -0.05047, 0, -0.38128, 0.10111, 0.91891, 0, 0.00738, 1.16733, -0.00785, 1]).reshape(4,4).T
G0=PECHO@np.linalg.inv(BW[nom.index('pecho')]);B=G0@B;BW=G0@BW;BW0=BW.copy()
P=np.array(d['P']).reshape(-1,3);I=np.array(d['I']).reshape(-1,3);si=np.array(d['si'],int).reshape(-1,4);sw=np.array(d['sw']).reshape(-1,4);sw/=sw.sum(1,keepdims=True)
_,u,inv=np.unique(np.round(P*5000).astype(int),axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
X=P[u];F=inv[I];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])];n=len(X);print(n,len(F))
W=np.zeros((n,len(nom)));
for k in range(4):np.add.at(W,(np.arange(n),si[u,k]),sw[u,k])
M=np.einsum('vj,jab->vab',W,B);ap=lambda M,X:np.einsum('...ab,...b->...a',M[...,:3,:3],X)+M[...,:3,3]
L=ap(M,X)
j=nom.index;Br=B[j('brazo_d')];hom=np.linalg.inv(B[j('brazo_d')])
# eje del brazo en reposo
A0=np.linalg.inv(B[j('brazo_d')])@BW[j('brazo_d')];o=A0[:3,3];eje=-A0[:3,1];fl=A0[:3,2]
t=(X-o)@eje/.29;q=(X-o);ang=np.degrees(np.arctan2(q@A0[:3,0]*-1,q@A0[:3,2]))
arm=sum(W[:,k] for k,a in enumerate(nom) if a.endswith('_d') and a.startswith(('brazo','antebrazo','mano','dedo')))
BW_mano=BW[j('mano_d')][:3,3]
print('hombro posado',BW[j('brazo_d')][:3,3],'codo',BW[j('antebrazo_d')][:3,3])
def norm(Y,F):
    c=np.cross(Y[F[:,1]]-Y[F[:,0]],Y[F[:,2]]-Y[F[:,0]]);n=np.zeros_like(Y)
    for k in range(3):np.add.at(n,F[:,k],c)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
def ejes(a,sube=0):
    v=np.array([np.sin(a)*np.cos(sube),np.sin(sube),np.cos(a)*np.cos(sube)]);u=np.array([np.cos(a),0,-np.sin(a)]);return u,np.cross(v,u),v
BW=Br@A0;iA=np.linalg.inv(A0);iB=np.linalg.inv(BW);LA=.29
loc=lambda m,p:p@m[:3,:3].T+m[:3,3]
cil=lambda q:(-q[:,1]/LA,np.arctan2(-q[:,0],q[:,2]),np.hypot(q[:,0],q[:,2]))  # t, angulo (0: hacia donde dobla el codo; + hacia fuera), radio
r0=loc(iA,X);p0=loc(iB,L)
t0,a0,ra=cil(r0);t1,a1,r1=cil(p0)
mano=sum(W[:,k] for k,a in enumerate(nom) if a.startswith(('mano','dedo')))
ante=sum(W[:,k] for k,a in enumerate(nom) if a.startswith(('antebrazo','mano','dedo')))
suave=lambda a,b,x:(lambda k:k*k*(3-2*k))(np.clip((x-a)/(b-a),0,1))
u,w,v=ejes(-.3);K=np.stack([u,w,v])          # a (u,v,d) de la vista de juego
Q=L@K.T;J=K@BW[:3,3];eje=K@(-BW[:3,1]);LA=.29
arr=np.array([.49,.87,0.]);arr-=eje*(arr@eje);arr/=np.linalg.norm(arr);fr=np.cross(eje,arr);fr*=np.sign(fr[2])
print('hombro',J.round(3),'eje',eje.round(2),'arriba',arr.round(2),'frente',fr.round(2))
def en(t,a=0,f=0):return J+eje*LA*t+arr*a+fr*f
def cap(p,a,b,ra,rb):
    a,b=np.array(a),np.array(b);ab=b-a;h=np.clip(((p-a)@ab)/(ab@ab),0,1);return np.linalg.norm(p-a-h[...,None]*ab,axis=-1)-(ra+(rb-ra)*h)
def huso(p,a,b,r,r0=.012,cima=.5):   # musculo: gordo en el medio y fino en los extremos
    a,b=np.array(a),np.array(b);ab=b-a;h=np.clip(((p-a)@ab)/(ab@ab),0,1)
    s=np.where(h<cima,h/cima,(1-h)/(1-cima));return (np.linalg.norm(p-a-h[...,None]*ab,axis=-1)-(r0+(r-r0)*np.sin(np.pi/2*s)**1.2))*.85
def une(ds,k):
    d=np.stack(ds);m=d.min(0);return m-k*np.log(np.exp(-(d-m)/k).sum(0))
ARM=(.35,.8);CODO=(.98,.72);TRAMO=(.10,.34);ALISA=14;FINO=5;BORDE=.7
PX=1216
def pt(x,y,d):return np.array([(x-512)/PX,1.177+(768-y)/PX,d])
def campo(p):
    hueso=cap(p,J,en(1),.044,.044)
    biceps=huso(p,pt(285,450,.0),pt(92,222,.110),.054,.034,.45)
    triceps=huso(p,pt(225,495,-.015),pt(65,240,.085),.054,.036,.45)
    delt=huso(p,pt(345,420,-.03),pt(225,375,-.02),.056,.03,.35)
    return une([une([hueso,triceps],.010),biceps,delt],.0065)
MU=K@BW_mano
def campo2(p):   # el antebrazo
    a,b=J+eje*LA,MU;return une([huso(p,a+[0,0,-.004],b+(b-a)*.25+[0,0,.0],.052,.040,.34),cap(p,a,b,.042,.034)],.008)
def raya(Z,N,pts,ancho,alto,dmin=-.12):
    P=np.array(pts,float);best=np.full(len(Z),9.)
    for a,b in zip(P[:-1],P[1:]):
        ab=b-a;h=np.clip(((Z[:,:2]-a)@ab)/(ab@ab),0,1);best=np.minimum(best,np.linalg.norm(Z[:,:2]-a-h[:,None]*ab,axis=1))
    return alto*np.exp(-(best/ancho)**2)*suave(.0,.35,N[:,2])*(Z[:,2]>dmin)*der*(ante<.02)
PX=1216;aM=lambda q:np.stack([(np.asarray(q,float)[...,0]-512)/PX,1.177+(768-np.asarray(q,float)[...,1])/PX],-1)   # de puntos de la lamina a metros
aP=lambda q:np.stack([q[...,0]*PX+512,768-(q[...,1]-1.177)*PX],-1)
# el contorno de la lamina (solo lo que da al fondo) y lo de dentro que no se mueve
BORDES=[[(262,152),(230,149),(190,150),(150,154),(110,161),(80,165),(56,174),(38,192),(30,216),(30,243),(35,268),(40,290),(50,325),(62,360),(76,392),(95,425),(118,455),(145,482),(170,503),(192,526),(212,552),(219,585),(229,615),(248,652),(270,700),(292,750),(318,785),(332,825),(338,870)],
[(290,342),(287,328),(281,313),(274,301),(265,290),(255,281),(244,273),(233,271),(221,267),(208,264),(196,261),(186,256),(177,250)],[(400,408),(380,385),(358,368),(335,356),(312,348)],[(175,247),(185,253),(196,257),(215,255),(240,250),(262,247),(284,246),(303,246)]]   # hacia fuera queda a la derecha segun se avanza
FIJOS=[(480,520),(560,600),(480,700),(430,850),(560,900),(345,200),(400,200),(440,960),(360,980),(320,1000),(520,1000),(700,500),(700,800),(330,1050),(560,1050),(560,400),(700,400),(400,620)]
import cv2
def silueta(Z,cuales):
    m=np.zeros((1100,800),np.uint8);p=np.round(aP(Z[:,:2])*16).astype(np.int32)
    for f in F[cuales[F].all(1)&(Z[F][:,:,0].min(1)<.2)]:cv2.fillConvexPoly(m,p[f],255,shift=4)
    return m
def ajusta(Z,tope=70):
    """Lleva el contorno al de la lamina: desde cada punto suyo busca, hacia fuera y hacia dentro, donde acaba la carne. El brazo y el antebrazo, que se tapan, cada uno por su lado."""
    todo=silueta(Z,ante<9);capa=[todo,silueta(Z,ante<.5),todo,silueta(Z,ante>.5)];pares=[];ss=np.arange(-tope,tope+.5,.5)
    for b,m in zip(BORDES,capa):
        b=np.array(b,float);t=np.gradient(b,axis=0);t/=np.linalg.norm(t,axis=1,keepdims=True);par=[]
        for q,e in zip(b,np.stack([-t[:,1],t[:,0]],1)):
            x,y=np.round(q[:,None]+e[:,None]*ss).astype(int);v=m[np.clip(y,0,1099),np.clip(x,0,799)]>0
            c=np.nonzero(v[:-1]&~v[1:])[0]
            k=ss[c[np.argmin(np.abs(ss[c]))]] if len(c) else np.nan;par.append((*(q+e*k),*q,k))
        par=np.array(par);k=par[:,4];k[np.abs(k)>tope-2]=np.nan            # los que se van a otro borde, fuera
        med=np.array([np.nanmedian(k[max(0,i-2):i+3]) if np.isfinite(k[max(0,i-2):i+3]).any() else np.nan for i in range(len(k))])
        pares.append(par[np.isfinite(k)&(np.abs(k-med)<14)][:,:4])
    l=np.concatenate(pares);l=np.hypot(l[:,0]-l[:,2],l[:,1]-l[:,3]);print('contorno: se aparta',l.mean().round(1),'px de media,',l.max().round(1),'como mucho;',len(l),'puntos')
    return pares
from scipy.interpolate import RBFInterpolator
def lleva(Z,LL,QQ):
    a=np.array(LL,float);b=np.array(QQ,float)
    o=np.r_[a[:,:2],b];h=np.r_[a[:,2:]-a[:,:2],b*0]
    f=RBFInterpolator(o,h,kernel='thin_plate_spline',smoothing=5);d=f(aP(Z[:,:2]))
    d*=(suave(620,480,aP(Z[:,:2])[:,0])*(1-suave(.0,.6,mano))*suave(955,900,aP(Z[:,:2])[:,1]))[:,None]
    Z=Z.copy();Z[:,0]+=d[:,0]/PX;Z[:,1]-=d[:,1]/PX;return Z
def zona(Z,x,y,r):return np.exp(-(((aP(Z[:,:2])-[x,y])/r)**2).sum(1))*(mano<.1)
def lija(Z,G,m,n,f=.6):
    for _ in range(n):Z=Z+m[:,None]*f*(G@Z-Z)
    return Z
PLANO=len(sys.argv)>4
# Cada musculo de la lamina coloreada, y lo que abulta (metros) y a cuantos pixeles del borde llega a lo alto
COLORES=dict(biceps=((30,95,250),.0115,52),triceps=((250,225,30),.006,36),braquial=((30,215,240),.005,22),deltoides=((240,50,45),.006,45),pecho=((65,185,70),.005,34),dorsal=((130,35,210),.0055,40),serrato=((250,130,20),.0065,15),oblicuo=((135,90,55),.003,26),recto=((250,115,165),.0045,15),flexores=((225,15,200),.008,30),supinador=((145,215,30),.006,11),cubital=((30,60,140),.006,20),trapecio=((20,150,150),.0,20),axila=((240,240,240),.0,20))
LAMINA=os.path.join(LAMINAS,'v_musculos.png')
PEZON=[(362,634),(686,676)]
def musculos():
    im=cv2.cvtColor(cv2.imread(LAMINA),cv2.COLOR_BGR2RGB).astype(np.float32);sat=im.max(2)-im.min(2);nm=list(COLORES)
    pal=np.array([COLORES[k][0] for k in nm],np.float32);cual=np.argmin(((im[:,:,None]-pal)**2).sum(-1),2)
    ok=((sat>70)|(im.min(2)>190))&(im.max(2)>95);alto=np.zeros(im.shape[:2],np.float32);gana=np.full(im.shape[:2],-1)
    for k,n in enumerate(nm):
        m=(ok&(cual==k)).astype(np.uint8);m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((5,5)));m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((3,3)))
        if n=='pecho':                                                      # el pezon, dentro del pecho y no en el borde
            for c in PEZON:cv2.circle(m,c,46,1,-1)
        if n=='biceps':m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((13,13)))   # las dos partes, un solo musculo
        d=cv2.distanceTransform(m,cv2.DIST_L2,5);_,H,r=COLORES[n];h=np.clip(d/r,0,1);alto=np.maximum(alto,H*np.sqrt(1-(1-h)**2));gana[m>0]=k
    suelto=cv2.GaussianBlur(alto,(0,0),9);y,x=np.mgrid[:alto.shape[0],:alto.shape[1]]   # en el costado, mas suave
    k=np.clip((y-540)/40,0,1);return cv2.GaussianBlur(alto,(0,0),3)*(1-k)+(.45*cv2.GaussianBlur(alto,(0,0),4)+.55*suelto)*k,gana,nm
def empuja(Z,par,peso,ancho=42,codo=0):
    """Como `lleva`, pero solo cerca de esos puntos y donde diga `peso`."""
    if not len(par):return Z
    p=aP(Z[:,:2]);w=np.exp(-((p[:,None]-par[None,:,:2])**2).sum(-1)/(2*ancho**2));d=(w@(par[:,2:]-par[:,:2]))/(w.sum(1)+1e-9)[:,None]*(w.max(1)*peso*der*(1-suave(0,.6,mano))*np.maximum(codo,suave(120,190,p[:,0])))[:,None]
    Z=Z.copy();Z[:,0]+=d[:,0]/PX;Z[:,1]-=d[:,1]/PX;return Z
arm_i=sum(W[:,k] for k,a in enumerate(nom) if a.endswith('_i') and a.startswith(('brazo','antebrazo')))
def pecho(Z,G):
    """Del pecho al costado, una curva seguida: al ensanchar la espalda y ahondar la axila, el pecho se quedaba en punta. El pezon y lo menudo se respetan."""
    q=aP(Z[:,:2]);v=(norm(Z,F)[:,2]>.05)&(X[:,0]<.02)&(arm<.5)&(ante<.02)
    pol=np.array([(300,600),(335,560),(400,560),(450,610),(440,655),(395,672),(340,668),(300,650)]);m=np.zeros((1100,800),np.uint8);cv2.fillPoly(m,[pol],255);w=cv2.GaussianBlur(m.astype(np.float32)/255,(0,0),16)
    w=w[np.clip(q[:,1],0,1099).astype(int),np.clip(q[:,0],0,799).astype(int)]*v
    anillo=v&(q[:,0]>225)&(q[:,0]<520)&(q[:,1]>520)&(q[:,1]<700)&(w<.35);i=np.nonzero(anillo)[0][::4]
    f=RBFInterpolator(q[i]/100,Z[i,2],kernel='thin_plate_spline',smoothing=3.,neighbors=400);L_=Z
    for _ in range(14):L_=L_+.6*(G@L_-L_)
    k=w>.01;h=np.zeros(len(Z));h[k]=f(q[k]/100)-L_[k,2];print('pecho: se corrige',(h*w).min().round(4),(h*w).max().round(4));Z=Z.copy();Z[:,2]+=h*w*.85;return Z
def toques(Z,G):
    if PLANO:return Z
    axila=np.clip(1.6*np.maximum.reduce([zona(Z,215,560,(70,70)),zona(Z,220,500,(60,50)),zona(Z,260,650,(50,60)),zona(Z,285,710,(40,55))]),0,1)*der
    codo=np.clip(1.6*np.maximum.reduce([zona(Z,130,235,(55,50)),zona(Z,160,310,(50,50)),zona(Z,75,330,(45,45)),zona(Z,60,250,(40,45))]),0,1)*der
    Z=lija(Z,G,axila,170);Z=lija(Z,G,np.clip(1.6*zona(Z,315,355,(42,34)),0,1)*der,70)
    for v in range(4):
        q=ajusta(Z);Z=lleva(Z,np.concatenate([q[0],q[2]]),FIJOS);q=ajusta(Z);e_=suave(.2,.9,ante);Z=empuja(Z,q[1],(1-e_));Z=empuja(Z,q[3],e_)
        # solo el fondo: el contorno ya esta en su sitio
        cara=np.maximum(suave(-.6,-.1,norm(Z,F)[:,2]),zona(Z,180,265,(45,45)));m=np.clip(1.5*np.maximum.reduce([zona(Z,185,380,(75,65)),zona(Z,240,430,(70,60)),zona(Z,155,205,(60,50)),zona(Z,120,330,(60,70)),zona(Z,185,275,(50,50)),zona(Z,265,560,(50,70)),zona(Z,300,680,(50,80))]),0,1)*der*cara
        for _ in range([0,0,0,0][v]):Z[:,2]+=m*.6*(G@Z[:,2]-Z[:,2])
    Z=lija(Z,G,np.clip(1.5*zona(Z,318,355,(34,28)),0,1)*der,30)
    Z=pecho(Z,G)
    N=norm(Z,F);d=raya(Z,N,aM(np.array([(235,445),(280,505),(312,558)])),.036,-.013)      # el hueco de la axila
    Z=Z+N*d[:,None]
    Z=lija(Z,G,np.clip(codo+zona(Z,240,360,(110,110)),0,1)*der,6,.5)
    Z=lija(Z,G,np.clip(1.5*np.maximum.reduce([zona(Z,175,275,(45,35)),zona(Z,120,300,(60,60)),zona(Z,90,220,(60,50))]),0,1)*der,30)      # sin bultitos entre el codo y el biceps
    for _ in range(3):
        q=ajusta(Z);Z=lleva(Z,np.concatenate([q[0],q[2]]),FIJOS);q=ajusta(Z);e_=suave(.2,.9,ante);Z=empuja(Z,q[1],(1-e_),20);Z=empuja(Z,q[3],e_)      # alisar encoge: el contorno, otra vez a su sitio
    Z=lija(Z,G,np.clip(1.4*zona(Z,255,285,(26,24)),0,1)*der*(1-suave(.2,.9,ante)),12)
    q=ajusta(Z);Z=empuja(Z,q[1],1-suave(.2,.9,ante),20)
    for _ in range(2):q=ajusta(Z);k=q[0];Z=empuja(Z,k[(k[:,0]<110)&(k[:,1]<330)],np.ones(len(Z)),16,1)      # la punta del codo
    Z=lija(Z,G,np.clip(1.5*zona(Z,45,205,(30,34)),0,1)*der,4);ajusta(Z)
    # sin pellizcos en la axila, la clavicula y el triceps, y el pecho con el relieve que tiene en reposo (el pezon se arrugaba)
    Z=lija(Z,G,np.clip(1.5*np.maximum.reduce([zona(Z,258,455,(22,26)),zona(Z,445,495,(34,24)),zona(Z,185,370,(24,30)),zona(Z,345,712,(34,20))]),0,1),16)
    Z=lija(Z,G,np.clip(1.5*zona(Z,640,692,(70,24)),0,1)*(arm_i<.05),25)
    w=np.clip(1.6*np.maximum(zona(Z,*PEZON[0],(42,42)),zona(Z,*PEZON[1],(42,42))),0,1)*(arm_i<.05);S0=lija(X,G,np.ones(len(X)),25);menudo=((X-S0)*norm(S0,F)).sum(1)
    Z=lija(Z,G,w,45);Z=Z+norm(Z,F)*(.45*menudo*w)[:,None]
    # la axila y el triceps, tambien de lado: sin colgajo ni escalon; y del cuello al hombro, seguido
    Z=lija(Z,G,np.clip(1.5*np.maximum.reduce([zona(Z,200,495,(46,48)),zona(Z,165,455,(40,40))]),0,1)*der,55)
    Z=lija(Z,G,np.clip(1.6*np.maximum(zona(Z,440,470,(62,48)),zona(Z,400,415,(40,36))),0,1),40)
    q=ajusta(Z);Z=lleva(Z,np.concatenate([q[0],q[2]]),FIJOS);ajusta(Z)
    # el antebrazo y el biceps se tocan hasta donde en la lamina
    for _ in range(5):
        e_=suave(.3,.7,ante);q=ajusta(Z);k=q[1];k=k[k[:,0]<215];Z=empuja(Z,k,1-e_,13,1);q=ajusta(Z);k=q[3];k=k[k[:,0]<225];Z=empuja(Z,k,e_,13,1);q=ajusta(Z);k=q[1];Z=empuja(Z,k[k[:,0]>=200],1-e_,15,1)
    Z=izquierdo(Z,G);Z=relieve(palma(Z,G),G);ajusta(Z);return Z
def silueta_i(Z):
    m=np.zeros((1100,1100),np.uint8);p=np.round(aP(Z[:,:2])*16).astype(np.int32)
    for f in F[((X[:,0]>.12)&(mano<.5))[F].all(1)]:cv2.fillConvexPoly(m,p[f],255,shift=4)
    return m
def izquierdo(Z,G):
    """El brazo del pulgar: su contorno, al de la lamina, con el codo en punta."""
    im=cv2.imread(os.path.join(LAMINAS,'v_torso.png')).astype(int)
    piel=cv2.morphologyEx(((im[:,:,2]-im[:,:,0])>22).astype(np.uint8),cv2.MORPH_OPEN,np.ones((9,9)));piel=cv2.morphologyEx(piel,cv2.MORPH_CLOSE,np.ones((15,15)))
    c=np.array([870.,620.]);izq=(X[:,0]>.12)*(1-suave(.0,.4,mano))
    for v in range(5):
        m=silueta_i(Z);par=[]
        for a in np.radians(np.arange(20,85,5)):
            e=np.array([np.cos(a),np.sin(a)]);t=np.arange(0,380,.5);x,y=np.round(c[:,None]+e[:,None]*t).astype(int);ok=(x>=0)&(x<1024)&(y>=0)&(y<1100);x,y,t=x[ok],y[ok],t[ok]
            A,B_=np.nonzero(piel[y,x]>0)[0],np.nonzero(m[y,x]>0)[0]
            if len(A) and len(B_):
                h,b=t[A[-1]],t[B_[-1]]
                if abs(h-b)<45:par.append((*(c+e*b),*(c+e*h)))
        par=np.array(par);l=np.hypot(par[:,0]-par[:,2],par[:,1]-par[:,3]);print('izquierdo: se aparta',l.mean().round(1),l.max().round(1),len(l))
        if v==4:break
        f_=np.clip(12/np.maximum(l,1e-6),0,1)*np.sin(np.linspace(0,np.pi,len(l)))**.5;par[:,2:]=par[:,:2]+(par[:,2:]-par[:,:2])*f_[:,None]
        p=aP(Z[:,:2]);w=np.exp(-((p[:,None]-par[None,:,:2])**2).sum(-1)/(2*[46,40,34,30][v]**2));d=(w@(par[:,2:]-par[:,:2]))/(w.sum(1)+1e-9)[:,None]*(w.max(1)*izq)[:,None]
        Z=Z.copy();Z[:,0]+=d[:,0]/PX;Z[:,1]-=d[:,1]/PX;Z=lija(Z,G,izq*(ante>.02)*.5,3)
    return Z
arm_d=sum(W[:,k] for k,a in enumerate(nom) if a.endswith('_d') and a.startswith(('brazo','antebrazo')))
def relieve(Z,G):
    """Los musculos, lo ultimo: si se alisa despues, se borran."""
    N=norm(Z,F);alto,gana,nm=musculos();q=aP(Z[:,:2]).astype(np.float32);k=int(np.ceil(len(q)/1000))*1000;u=np.resize(q[:,0],(k//1000,1000));w=np.resize(q[:,1],(k//1000,1000));h=cv2.remap(alto,u,w,1).ravel()[:len(q)]
    cerca=visto(Z,N)
    for _ in range(4):cerca=np.minimum(cerca,G@cerca)
    cerca=cerca*suave(.05,.45,N[:,2])*(1-suave(0,.3,mano))*suave(960,900,q[:,1])
    cerca=np.where(arm_i>.2,cerca*suave(.3,.75,N[:,2]),cerca)          # en el borde del brazo del pulgar haria un pico
    tronco=1-np.clip(1.5*(arm_i+arm_d),0,1);d=h*cerca*np.where((X[:,0]>.15)&(arm_i>.2),1.5,1)*(1+.9*tronco);p=lambda *q:aM(np.array(q))
    d+=raya(Z,N,p((292,348),(301,388),(301,428),(292,452)),.011,-.0105)*cerca      # donde el biceps se monta sobre el hombro
    d+=raya(Z,N,p((569,450),(570,560),(568,660)),.011,-.006)*cerca      # entre los dos pechos
    for pts,an,al in [(((312,702),(345,714)),.011,.0055),(((318,727),(352,730)),.007,-.005),(((322,742),(362,772),(400,826)),.011,.006),(((326,764),(356,798),(384,846)),.008,-.0045),(((318,772),(342,812),(362,850)),.011,.004),(((372,752),(410,800)),.010,-.003)]:
        d+=raya(Z,N,p(*pts),an,al*.75)*cerca
    d+=.0045*np.exp(-(((q-[948,930])/[34,30])**2).sum(1))*cerca*(arm_i>.2)                     # la punta del codo
    for _ in range(3):d=.5*d+.5*(G@d)
    w=np.clip(1.5*np.maximum(zona(Z,*PEZON[0],(34,34)),zona(Z,*PEZON[1],(34,34))),0,1)*(arm_i<.05);b=d
    for _ in range(25):b=b+.6*(G@b-b)
    d=d*(1-w)+b*w
    # el nudo entre el hombro y el brazo del pulgar, y el pecho de ese lado, mas suaves; el ombligo, como estaba
    w=np.clip(1.5*np.maximum(zona(Z,853,624,(46,40)),zona(Z,735,560,(55,60))),0,1);b=d
    for _ in range(40):b=b+.6*(G@b-b)
    d=(d*(1-w)+b*w)*(1-.55*np.clip(1.5*zona(Z,853,624,(40,36)),0,1))*(1-np.clip(1.4*zona(Z,532,890,(30,34)),0,1))
    return Z+N*d[:,None]
def palma(Z,G):
    """La muneca, igual de gruesa que el antebrazo, y el canto de la mano, redondo, sin el pico que hace la base del pulgar al esconderse."""
    dedos=sum(W[:,k] for k,a in enumerate(nom) if a.startswith('dedo') and not a.startswith('dedo4'));yema=sum(W[:,k] for k,a in enumerate(nom) if a.startswith(('dedo41','dedo42')))
    aqui=der*(ante>.5)*(1-suave(.0,.3,dedos))*(1-suave(.0,.5,yema))
    g=lambda x,y,rx,ry:np.exp(-(((aP(Z[:,:2])-[x,y])/[rx,ry])**2).sum(1))*aqui
    for x,y,rx,ry,al in [(300,232,26,20,.004),(322,238,20,22,.003),(334,262,16,22,.002)]:
        N=norm(Z,F);Z=Z+N*(g(x,y,rx,ry)*al)[:,None]
    Z=lija(Z,G,np.clip(1.6*np.maximum.reduce([g(312,248,24,22),g(332,222,24,24),g(300,225,26,30),g(318,175,26,26),g(325,268,20,18)]),0,1),45)
    q=np.exp(-(((aP(Z[:,:2])-[323,261])/[13,12])**2).sum(1))*der*(ante>.5)*(1-suave(.0,.3,dedos));Z=lija(Z,G,np.clip(2*q,0,1),40)
    return Z
def visto(Z,N):
    """1 donde ese punto da a la camara y no lo tapa nada."""
    q=aP(Z[:,:2]);x,y=np.round(q/4).astype(int).T;x=np.clip(x,0,274);y=np.clip(y,0,383);h=np.full((384,275),-9.);np.maximum.at(h,(y,x),Z[:,2])
    h=cv2.dilate(h.astype(np.float32),np.ones((3,3)));return (Z[:,2]>h[y,x]-.035).astype(float)
# La camara de la celebracion: a 3 m, a 1.297 de alto, mirando a 1.177 y con 23.6 grados. Lo que se acerca a ella sale mas grande,
# asi que `toques` trabaja con cada punto llevado a donde se ve (`mira`) y luego se deshace (`vuelve`).
FOCO=768/np.tan(np.radians(11.8));INCL=np.arctan2(.12,3.);CI,SI=np.cos(INCL),np.sin(INCL);LEJOS=np.hypot(3.,.12)
def mira(Z):
    y=Z[:,1]-1.297;z=Z[:,2]-3.;h=-(z*CI+y*SI);v=y*CI-z*SI
    return np.stack([Z[:,0]/h*FOCO/PX,v/h*FOCO/PX+1.177,Z[:,2]],1)
def vuelve(P):
    a=P[:,0]*PX/FOCO;b=(P[:,1]-1.177)*PX/FOCO;z=P[:,2]-3.;h=-z/(CI+b*SI);y=h*(b*CI-SI)
    return np.stack([a*h,y+1.297,P[:,2]],1)
ALISA_AXILA=60
n=len(X)
E=np.unique(np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1),axis=0)
G=sp.coo_matrix((np.ones(2*len(E)),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),(n,n)).tocsr();G=sp.diags(1/np.maximum(np.asarray(G.sum(1)).ravel(),1))@G
der=X[:,0]<0
# El brazo entero, del hombro a la muneca, como un tubo que se dobla en arco: cada punto conserva su sitio a lo largo y alrededor,
# y sale hasta donde llegan los musculos. Con los huesos solo, la carne del codo se monta sobre el biceps.
reposo=[(np.linalg.inv(B[j(k_)])@BW0[j(k_)])[:3,3] for k_ in('brazo_d','antebrazo_d','mano_d')]
EC=J+eje*LA;u1=eje;u2=MU-EC;LB=np.linalg.norm(u2);u2=u2/LB
def curva(a,b,c,w):
    """De a a c pasando cerca de b: 401 puntos, con s de 0 a 2 (1 en el codo)."""
    s=np.linspace(0,2,401);P=np.where(s[:,None]<1,a+(b-a)*s[:,None],b+(c-b)*(s[:,None]-1));p0=a+(b-a)*(1-w);p2=b+(c-b)*w
    m=np.abs(s-1)<w;h=((s[m]-1+w)/(2*w))[:,None];P[m]=(1-h)**2*p0+2*h*(1-h)*b+h**2*p2
    T=np.gradient(P,axis=0);T/=np.linalg.norm(T,axis=1,keepdims=True);return s,P,T
ss_,P0,T0=curva(*reposo,.12);_,P1,T1=curva(J,EC,MU,.24)
tubo=np.nonzero(der&((arm>.05)|(ante>.05)))[0];from scipy.spatial import cKDTree
i0=cKDTree(P0).query(X[tubo])[1];sv=ss_[i0]
hb=np.cross(u1,u2);hb/=np.linalg.norm(hb);h0=np.cross(T0[200],[0,0,1.]);h0/=np.linalg.norm(h0)
def marco(T,h):e=h-T*(T@h)[:,None];e/=np.linalg.norm(e,axis=1,keepdims=True);return e,np.cross(T,e)
a0_,b0_=marco(T0,h0);a1_,b1_=marco(T1,hb)
v0=X[tubo]-P0[i0];v1_=Q[tubo]-P1[i0];f0=np.arctan2((v0*b0_[i0]).sum(1),(v0*a0_[i0]).sum(1));f1=np.arctan2((v1_*b1_[i0]).sum(1),(v1_*a1_[i0]).sum(1))
g_=np.exp(1j*(f1-f0));ce=np.r_[np.arange(.3,.76,.05),np.arange(1.3,1.86,.05)];md=np.array([g_[np.abs(sv-q)<.04].mean() for q in ce]);dl=np.unwrap(np.angle(md));print('giro',dl.round(2),'fija',np.abs(md).round(2))
dl=np.interp(sv,ce,dl);fi=f0+dl;dir=a1_[i0]*np.cos(fi)[:,None]+b1_[i0]*np.sin(fi)[:,None];c=P1[i0]
fuera_=u1-u2;fuera_/=np.linalg.norm(fuera_);flex=u2-u1*(u1@u2);flex/=np.linalg.norm(flex);nb=u1+u2;nb/=np.linalg.norm(nb)
def bulto(p):
    e2=u1-u2*(u1@u2);e2=-e2/np.linalg.norm(e2)           # hacia dentro del doblez, desde el antebrazo
    A=lambda t,x=0:J+u1*LA*t+flex*x
    Bz=lambda t,x=0:EC+u2*LB*t+e2*x
    biceps=huso(p,A(.06,.030),A(1.06,.024),.066,.038,.52);triceps=huso(p,A(-.12,-.022),A(.97,-.012),.051,.030,.42)
    hueso=cap(p,A(0),A(.95),.043,.033);lat=hb*np.sign(hb[2]);ante1=huso(p,Bz(-.04,.014)+lat*.008,Bz(1.12,.0),.055,.030,.17);arriba=huso(p,Bz(-.06,-.012)+lat*.012,Bz(1.0,-.004),.040,.024,.34);detras=huso(p,Bz(-.02,-.004)-lat*.018,Bz(1.02,-.002),.040,.024,.30);ante2=cap(p,Bz(0),Bz(1),.040,.033)
    punta=cap(p,EC+fuera_*.002,EC+fuera_*.050+u1*.010,.026,.007)       # la punta del codo
    return une([une([hueso,triceps,ante2,punta],.012),biceps,une([ante1,arriba,detras],.005)],.007)
s=np.linspace(0,.13,131);D=np.concatenate([np.stack([bulto(c[a:a+6000]+dir[a:a+6000]*x) for x in s]) for a in range(0,len(c),6000)],1)
sale=np.argmax(D>0,0);hay=(D>0).any(0);R=np.where(hay,s[sale]-.001*np.clip(D[sale,np.arange(len(c))]/(D[sale,np.arange(len(c))]-D[np.maximum(sale-1,0),np.arange(len(c))]+1e-9),0,1),.05)
lado=np.where(sv<1,1,-1);baja=(dir@nb)*lado;dist=-((c-EC)@nb)*lado        # dentro del doblez, cada mitad en su lado
R=np.where((baja>1e-3)&(dir@fuera_<0),np.minimum(R,np.maximum(dist-.0008,0)/np.maximum(baja,1e-3)),R)
LLENA=float(os.environ.get('LLENA','.22'));hasta=np.minimum(np.maximum(dist-.0008,0)/np.maximum(baja,1e-3),.06)   # en el doblez, carne con carne
R=np.where((baja>1e-3)&(dir@fuera_<0),np.maximum(R,R+(hasta-R)*(1-suave(LLENA*.6,LLENA,np.abs(sv-1)))),R)
pt_=suave(.12,.36,sv)*suave(.3,.8,np.maximum(arm[tubo],ante[tubo]))*(1-suave(1.62,1.97,sv))*(1-suave(.02,.3,mano[tubo]))
peso=np.zeros(n);peso[tubo]=pt_;Z=Q.copy();Z[tubo]+=(c+dir*R[:,None]-Q[tubo])*pt_[:,None]
# alisa la costura entre lo esculpido y lo que habia
costura=4*peso*(1-peso)
for _ in range(4):costura=np.maximum(costura,.85*(G@costura))
borde=np.where(der&(ante<.02),np.clip(costura*1.5,0,1),0)*BORDE
for _ in range(ALISA):Z=Z+borde[:,None]*.5*(G@Z-Z)
todo=(peso>.0)*.5
for _ in range(FINO):Z=Z+todo[:,None]*(G@Z-Z);Z=Z-todo[:,None]*1.03*(G@Z-Z)
pr=np.abs(vuelve(mira(Z))-Z).max();print('ida y vuelta',pr);assert pr<1e-9
Z=vuelve(toques(mira(Z),G))
Y=Z@K;print('mueve',np.linalg.norm(Y-L,axis=1).max().round(3))
d=np.einsum('vab,vb->va',np.linalg.inv(M[:,:3,:3]),Y-L);m=np.linalg.norm(d,axis=1);print('max',m.max(),'cond',np.linalg.cond(M[m>1e-4,:3,:3]).max())
# hacia donde mira cada punto ya posado, llevado al reposo: con lo que se tuerce el brazo, calculado en reposo sale mal la luz
R3=M[:,:3,:3];nr=np.einsum('vab,vb->va',np.linalg.inv(R3),norm(Y,F));nr/=np.linalg.norm(nr,axis=1,keepdims=True);
for _ in range(9):nr=nr+.6*(G@nr-nr)       # la luz, sin motas
nr/=np.linalg.norm(nr,axis=1,keepdims=True);luz=nr
k=m>1e-5;aqui=np.linalg.norm(G@m[:,None],axis=1)>1e-5;np.savez_compressed(sys.argv[2],X=X.astype(np.float32),L=np.where(((k|aqui)&(arm_i<.05))[:,None],luz,0).astype(np.float32),IZ=np.clip(suave(.0,.5,arm_i+mano*(X[:,0]>0)),0,1).astype(np.float32),D=np.where(k[:,None],d,0).astype(np.float32))

if len(sys.argv)>3:np.savez(sys.argv[3],Y=Y,F=F,L=L)
