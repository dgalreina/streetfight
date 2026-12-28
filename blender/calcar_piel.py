"""Calca la piel y el vello de la lámina de la victoria sobre la piel de base del cuerpo.

    python blender/calcar_piel.py volcado.json blender/cuerpo/piel_base.jpg blender/cuerpo/piel.jpg

`volcado.json`: la malla celebrando, vista con la cámara de la lámina (en píxeles X, en metros W, en reposo B, el dibujo U, los triángulos I y la cámara, ojo).
Si cambia la forma del cuerpo o la postura, hay que volver a calcar. La lámina es privada: no se sube.
"""
import os,sys,json,numpy as np,cv2
from scipy.interpolate import RBFInterpolator
from scipy.spatial import cKDTree
d=json.load(open(sys.argv[1]));lam=cv2.imread(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','referencias','diseno','v_torso.png')).astype(np.float32)/255;piel=cv2.imread(sys.argv[2]).astype(np.float32)/255
X=np.array(d['X']).reshape(-1,3);Wd=np.array(d['W']).reshape(-1,3);U=np.array(d['U']).reshape(-1,2);B=np.array(d['B']).reshape(-1,3);I=np.array(d['I']).reshape(-1,3);ojo=np.array(d['ojo'])
H=piel.shape[0]
# del cinturón para abajo la lámina no enseña piel: se sigue con el vello de encima del ombligo, fundido y con el tono de lo de al lado
yy,xx=np.mgrid[0:1536,0:1024].astype(np.float32);tope=np.interp(np.arange(1024),[300,340,430,555,680,755,800],[942,946,962,970,962,946,942])-4
sube=np.roll(lam,135,axis=0);bl=lambda a:cv2.GaussianBlur(a,(0,0),16);fila=np.clip(tope-22,0,1535).astype(int);col_=np.arange(1024)
raz_=np.clip(bl(lam)[fila,col_]/np.maximum(bl(sube)[fila,col_],.05),.7,1.4)[None];pasa=np.clip((yy-tope[None]+16)/16,0,1)*((yy<1034)&(xx>338)&(xx<752))
lam=(lam*(1-pasa[...,None])+sube*raz_*pasa[...,None]).astype(np.float32);bajo=(yy>930)&(yy<1034)&(xx>338)&(xx<752)
# manchas de vello de la piel de base que al mover los brazos quedan fuera de sitio: encima, piel lisa de al lado (sitio, tamaño, de dónde)
def tapa(im,c,t,de):
    k=H/1500;q=lambda p:(int(p[0]*k),int(p[1]*k));(w,h),(x,y)=q(t),q(de);m=np.zeros((2*h,2*w),np.uint8);cv2.ellipse(m,(w,h),(w-3,h-3),0,0,360,255,-1)
    return cv2.seamlessClone(im[y-h:y+h,x-w:x+w].copy(),im,m,q(c),cv2.NORMAL_CLONE)
b8=np.clip(piel*255,0,255).astype(np.uint8)
for z in(((210,440),(50,30),(172,512)),((645,440),(50,30),(690,512)),((826,1440),(30,24),(872,1385)),((1084,1445),(30,24),(1038,1385))):b8=tapa(b8,*z)
kk=H/1500;yy=np.arange(445,585)
for xs in(np.interp(yy,[445,500,540,585],[112,117,121,118]),np.interp(yy,[445,500,540,585],[742,737,733,737])):
    X0=int((xs.min()-24)*kk);X1=int((xs.max()+24)*kk);Y0=int(445*kk);Y1=int(585*kk);z=b8[Y0:Y1,X0:X1].astype(np.float32)
    gx,gy=np.meshgrid(np.arange(X1-X0),np.arange(Y1-Y0));cx=np.interp((gy+Y0)/kk,yy,xs)*kk-X0;iz=(gx<cx-1).astype(np.float32);de=(gx>cx+1).astype(np.float32)
    bl=lambda m:cv2.GaussianBlur(z*m[...,None],(0,0),16)/np.maximum(cv2.GaussianBlur(m,(0,0),16),1e-3)[...,None]
    fl=np.where((iz>0)[...,None],z/np.maximum(bl(iz),1),z/np.maximum(bl(de),1));fl=np.where(((iz+de)==0)[...,None],1,fl)
    m=((abs(gx-cx)<17*kk)&(gy>4)&(gy<gy.max()-4)).astype(np.uint8)*255
    b8=cv2.seamlessClone(np.clip(fl*z.mean((0,1)),0,255).astype(np.uint8),b8,m,(int((X0+X1)/2) if False else X0+(np.nonzero(m)[1].min()+np.nonzero(m)[1].max()+1)//2,Y0+(np.nonzero(m)[0].min()+np.nonzero(m)[0].max()+1)//2),cv2.NORMAL_CLONE)
piel=b8.astype(np.float32)/255
# juego -> lámina
# por dentro, puntos de la malla en reposo (metros) y dónde caen en la lámina: así el medio del dibujo va por el medio del cuerpo
delante=np.nonzero(B[:,2]>.04)[0]
def en(x,y):return X[delante[np.argmin(np.hypot(B[delante,0]-x,B[delante,1]-y))],:2]
omb=min((k for k in delante if abs(B[k,0])<.002 and 1.05<B[k,1]<1.13),key=lambda k:B[k,2]);print('ombligo',B[omb])
MIDE=[(0,1.46,562,452),(0,1.40,558,500),(0,1.34,556,575),(0,1.31,557,630),(0,1.25,557,692),(0,1.19,557,790),(0,1.13,556,868),(0,B[omb,1],555,920),(0,1.05,556,962),(0,1.01,557,995),
(-.113,1.277,406,655),(.113,1.277,728,691),(-.134,1.277,386,649),(-.155,1.277,367,641),(-.145,1.30,370,606),(-.15,1.33,364,556),(-.135,1.25,392,690),(-.06,1.246,500,702),(-.105,1.247,440,712),(.06,1.246,612,704),(.105,1.247,694,742)]
P=np.array([[*en(x,y),u,v] for x,y,u,v in MIDE]+[
[217,560,219,560],[250,650,258,650],[285,720,292,720],[335,850,343,850],[330,930,340,930],[745,900,753,900],[738,850,748,850],[350,1020,344,965],[735,998,750,962],[720,800,750,800],
[770,460,765,468],[870,490,850,500],[905,560,900,585],[900,605,905,645],[950,740,965,740],[985,860,985,875],[940,927,945,945],[820,880,835,900],[775,795,808,800],
[820,740,880,725],[170,245,190,264],[270,285,262,293],[290,335,291,345],[310,470,316,470],[325,560,334,565],[555,440,560,450],[650,400,652,402],[470,385,468,390],
[32,215,32,215],[60,165,58,167],[150,145,150,150],[60,340,60,340],[110,450,110,447],[200,525,203,525],[240,140,240,152],[240,248,240,250]],float)
warp=RBFInterpolator(P[:,:2],P[:,2:],kernel='thin_plate_spline',smoothing=30)
N=np.zeros_like(Wd);c=np.cross(Wd[I[:,1]]-Wd[I[:,0]],Wd[I[:,2]]-Wd[I[:,0]])
_,inv=np.unique(np.round(B*5000).astype(int),axis=0,return_inverse=True);inv=inv.ravel();Nn=np.zeros((inv.max()+1,3))
for k in range(3):np.add.at(Nn,inv[I[:,k]],c)
N=Nn[inv];N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
v=ojo-Wd;v/=np.linalg.norm(v,axis=1,keepdims=True);cara=(N*v).sum(1)
def toma(im,x,y,it=cv2.INTER_LINEAR):
    n=len(x);k=-(-n//4096)*4096;f=lambda a:np.pad(np.asarray(a,np.float32),(0,k-n)).reshape(-1,4096)
    o=cv2.remap(im,f(x),f(y),it);return o.reshape(k,-1)[:n]
def pinta(T,A,forma,z=None):
    """Rasteriza triángulos T (n,3,2) con atributos A (n,3,k)."""
    h,w=forma;out=np.full((h,w,A.shape[2]),np.nan,np.float32);zb=np.full((h,w),np.inf,np.float32)
    for t,a,i in zip(T,A,range(len(T))):
        x0,y0=np.floor(t.min(0)).astype(int);x1,y1=np.ceil(t.max(0)).astype(int)+1
        x0=max(x0,0);y0=max(y0,0);x1=min(x1,w);y1=min(y1,h)
        if x1<=x0 or y1<=y0:continue
        gx,gy=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5)
        e1,e2=t[1]-t[0],t[2]-t[0];D=e1[0]*e2[1]-e1[1]*e2[0]
        if abs(D)<1e-9:continue
        px,py=gx-t[0,0],gy-t[0,1];b=(px*e2[1]-py*e2[0])/D;c_=(e1[0]*py-e1[1]*px)/D;a_=1-b-c_
        m=(a_>=-.02)&(b>=-.02)&(c_>=-.02)
        if not m.any():continue
        val=a_[...,None]*a[0]+b[...,None]*a[1]+c_[...,None]*a[2]
        if z is not None:
            zz=val[...,z];m&=zz<zb[y0:y1,x0:x1];zb[y0:y1,x0:x1][m]=zz[m]
        out[y0:y1,x0:x1][m]=val[m]
    return out
fr=c@np.array([0,0,0.])*0+((c*(ojo-Wd[I].mean(1))).sum(1))>0
prof=pinta(X[I[fr]][:,:,:2],X[I[fr]][:,:,2:3],(1536,1024),0)[...,0]
A=np.concatenate((X,cara[:,None],B),1).astype(np.float32)
Q=np.stack((U[:,0]*H,U[:,1]*H),1)   # la v del GLB va de arriba abajo
G=pinta(Q[I],A[I],(H,H));vale=~np.isnan(G[...,0]);print('texeles',vale.mean().round(3))
g=G[vale];sx=np.clip(g[:,0],0,1023);sy=np.clip(g[:,1],0,1535)
z=toma(np.nan_to_num(prof,nan=9).astype(np.float32),sx-.5,sy-.5,cv2.INTER_NEAREST).ravel()
ve=(g[:,2]<z+3e-4)&(g[:,0]>0)&(g[:,0]<1023)
# el warp, en rejilla
yy,xx=np.mgrid[0:1536:8,0:1024:8];w=warp(np.stack((xx.ravel(),yy.ravel()),1).astype(float)).reshape(*xx.shape,2).astype(np.float32)
m=lambda a:toma(a,sx/8,sy/8).ravel()
lx,ly=m(w[...,0]),m(w[...,1])
# lo que en la lámina no es piel del cuerpo
hsv=cv2.cvtColor(lam,cv2.COLOR_BGR2HSV);piel_l=((hsv[...,1]>.27)&(hsv[...,0]<40)).astype(np.uint8)
piel_l=cv2.morphologyEx(piel_l,cv2.MORPH_CLOSE,np.ones((25,25)));fuera=1-piel_l
def poli(p):cv2.fillPoly(fuera,[np.array(p,np.int32)],1)
PUÑO=[(752,648),(790,638),(796,565),(818,550),(838,565),(840,632),(858,662),(872,725),(850,792),(815,802),(764,778),(753,742),(747,700)];poli(PUÑO)         # el puño
poli([(838,640),(882,690),(888,800),(830,818)]);poli([(744,600),(780,600),(775,800),(744,800)]);poli([(345,340),(480,330),(480,410),(400,405)]);poli([(228,130),(440,130),(440,300),(330,310),(240,262)]);poli([(440,0),(710,0),(700,330),(640,415),(520,415),(455,300)])  # muñequera, mano y cabeza
fuera[bajo]=0;fuera[1034:]=1
dentro=cv2.distanceTransform(1-fuera,cv2.DIST_L2,5);borde=np.zeros(fuera.shape,np.float32);cv2.fillPoly(borde,[np.array([(175,400),(330,400),(360,640),(230,640),(200,520)],np.int32)],1);cv2.fillPoly(borde,[np.array([(690,540),(900,540),(880,640),(900,720),(860,840),(690,820)],np.int32)],1.4);borde=cv2.GaussianBlur(borde,(0,0),12)
deja=np.clip((dentro-10+6*borde)/np.maximum(24-12*borde,7),0,1)
# la luz de la lámina, medio quitada: la de la piel, no la del vello
Y=lam.max(2);mask=(fuera==0)
ch=cv2.resize(np.where(mask,Y,0),(256,384),interpolation=cv2.INTER_AREA);env=cv2.dilate(ch,np.ones((9,9)));mw=(env>.2).astype(np.float32)
env=cv2.GaussianBlur(env*mw,(0,0),9)/np.maximum(cv2.GaussianBlur(mw,(0,0),9),1e-3);env=cv2.resize(env,(1024,1536),interpolation=cv2.INTER_CUBIC)
ref=np.median(env[mask]);plana=lam*((ref/np.maximum(env,.3))**.65)[...,None]
fd=cv2.GaussianBlur(plana,(0,0),7);plana=plana*np.clip(plana.max(2)/np.maximum(fd.max(2),.05),.3,1)[...,None]**.45
r=lambda im,it=cv2.INTER_CUBIC:toma(im,lx,ly,it)
col=r(plana);ax=toma(borde,lx,ly)[:,0];peso=np.clip((g[:,3]-(.38-.33*ax))/(.32-.17*ax),0,1)*ve*r(deja,cv2.INTER_LINEAR)[:,0]
C=np.zeros((H,H,3),np.float32);C[vale]=col;K=np.zeros((H,H),np.float32);K[vale]=peso
vv=vale.astype(np.uint8);_,lab=cv2.distanceTransformWithLabels(1-vv,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
iy,ix=np.nonzero(vv);tab=np.zeros(lab.max()+1,np.int64);tab[lab[iy,ix]]=iy*H+ix
def llena(a):return a.reshape(H*H,-1)[tab[lab]].reshape(a.shape)
blando=lambda K,n,g:np.minimum(K,cv2.GaussianBlur(cv2.erode(K,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n,n))),(0,0),g))
K=blando(llena(K),31,8);C=llena(C)
# el pezon izquierdo, junto al puño, tambien del otro lado
kk=H/1500;pz=G[int(405*kk),int(290*kk),4:7]*[-1,1,1];dz=np.linalg.norm(np.nan_to_num(G[...,4:7],nan=9)-pz,axis=2);print('pezon',pz)
K*=np.clip((dz-.020)/.014,0,1).astype(np.float32)
# lo tapado (bajo el puño, la otra axila) se copia del otro lado del cuerpo
paso=8;Pm=G[paso//2::paso,paso//2::paso,4:7];okm=vale[paso//2::paso,paso//2::paso]
fino=4;Pf=G[fino//2::fino,fino//2::fino,4:7].reshape(-1,3);kf=K[fino//2::fino,fino//2::fino].ravel()>.6;kf&=~np.isnan(Pf[:,0])
yf,xf=np.mgrid[fino//2:H:fino,fino//2:H:fino];sit=np.stack((xf.ravel(),yf.ravel()),1)[kf].astype(np.float32)
dist,jj=cKDTree(Pf[kf]).query(Pm[okm]*[-1,1,1],distance_upper_bound=.004,workers=2)
hay=np.isfinite(dist);M=np.zeros((*okm.shape,2),np.float32);O=np.zeros(okm.shape,np.float32)
t=np.zeros((len(dist),2),np.float32);t[hay]=sit[jj[hay]];M[okm]=t;O[okm]=hay
W_=cv2.GaussianBlur(O,(0,0),1.2);M=cv2.GaussianBlur(M,(0,0),1.2)/np.maximum(W_,1e-3)[...,None]
O=cv2.erode(O,np.ones((3,3)));M=cv2.resize(M,(H,H),interpolation=cv2.INTER_LINEAR);O=cv2.resize(O,(H,H),interpolation=cv2.INTER_LINEAR)
print('espejo',O[vale].mean().round(3))
Ce=cv2.remap(C,M[...,0],M[...,1],cv2.INTER_CUBIC);Ke=cv2.remap(K,M[...,0],M[...,1],cv2.INTER_LINEAR)*O
# con el brazo bajado, la punta del vello de la axila izquierda asomaria en el pecho
yy,xx=np.mgrid[0:H,0:H]/kk;Ke=Ke*(1-np.clip((700-xx)/40,0,1)*np.clip((xx-612)/10,0,1)*np.clip((yy-345)/12,0,1)*np.clip((425-yy)/20,0,1)).astype(np.float32)
C=C*K[...,None]+Ce*(1-K)[...,None];K=np.maximum(K,Ke)

K=llena(K);C=llena(C)
K=np.minimum(K,cv2.GaussianBlur(cv2.erode(K,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(35,35))),(0,0),9))
# el tono de lo demás, llevado al de la lámina
b=(K>.9);sat=lambda q:np.percentile(q,65,axis=0)
ga=sat(C[b])/sat(piel[b]);print('tono lamina/base (BGR)',ga.round(3),'cubre',(K>.5)[vale].mean().round(3))
C/=ga  # de momento se lleva la lámina al tono de la base
ch=cv2.resize(piel,(1024,1024),interpolation=cv2.INTER_AREA);vm=cv2.resize(vale.astype(np.float32),(1024,1024),interpolation=cv2.INTER_AREA)
bl=lambda sg:cv2.GaussianBlur(ch*vm[...,None],(0,0),sg)/np.maximum(cv2.GaussianBlur(vm,(0,0),sg),.02)[...,None]
yy,xx=np.mgrid[0:1024,0:1024]/1024;br=cv2.GaussianBlur(((yy>.55)&(xx>.345)).astype(np.float32),(0,0),3)
gan=1+(np.clip((bl(70)/np.maximum(bl(9),.05)),.75,1.6)**.8-1)*br[...,None]
piel=piel*cv2.resize(gan.astype(np.float32),(H,H),interpolation=cv2.INTER_LINEAR)
# lo que no se calca, al tono de lo que tiene al lado
q=lambda a:cv2.resize(a,(512,512),interpolation=cv2.INTER_AREA)
k=q((K>.5).astype(np.float32));lc=q(np.where(K[...,None]>.5,C,0));lb=q(np.where(K[...,None]>.5,piel,0))
num=0;den=0
for sg,pe in((6,1),(16,.05),(45,.002)):
    num=num+pe*cv2.GaussianBlur(lc,(0,0),sg);den=den+pe*cv2.GaussianBlur(lb,(0,0),sg)
raz=np.clip((num+1e-5)/(den+1e-5),.75,1.35);cerca_=np.clip(cv2.GaussianBlur(k,(0,0),22)*4,0,1)[...,None];raz=1+(raz-1)*cerca_
print('tono de alrededor',raz.min().round(2),raz.max().round(2))
piel=piel*cv2.GaussianBlur(cv2.resize(raz,(H,H),interpolation=cv2.INTER_LINEAR),(0,0),6)
out=piel*(1-K[...,None])+C*K[...,None]
# en cada junta del dibujo (costados, axilas, muñecas), los dos lados, medio camino hacia el tono del otro
pa=4;h=H//pa;vs=vale[pa//2::pa,pa//2::pa].astype(np.uint8);Gs=G[pa//2::pa,pa//2::pa,4:7]
im_=np.clip(out,0.01,1)**2.2;lo=cv2.resize(np.where(vale[...,None],im_,0).astype(np.float32),(h,h),interpolation=cv2.INTER_AREA);lw=cv2.resize(vale.astype(np.float32),(h,h),interpolation=cv2.INTER_AREA)
lo=np.log(np.maximum(cv2.GaussianBlur(lo,(0,0),7)/np.maximum(cv2.GaussianBlur(lw,(0,0),7),.01)[...,None],1e-4))
nn,isla=cv2.connectedComponents(vs);corr=np.zeros((h,h,3),np.float32);bor=(cv2.erode(vs,np.ones((5,5)))==0)&(vs>0);by,bx=np.nonzero(bor);pb=Gs[by,bx];lb_=isla[by,bx];tiene=np.zeros((h,h),np.uint8)
for i in np.unique(lb_):
    m=lb_==i
    if m.sum()<50 or (~m).sum()<50:continue
    dd,jj=cKDTree(pb[~m]).query(pb[m]);ok=dd<.005;yy_,xx_=by[m][ok],bx[m][ok];oy,ox=by[~m][jj[ok]],bx[~m][jj[ok]]
    corr[yy_,xx_]=.5*(lo[oy,ox]-lo[yy_,xx_]);tiene[yy_,xx_]=1
num=0;den=0;tf=tiene.astype(np.float32)
for sg,pe in((3,1),(9,.03),(26,.001)):num=num+pe*cv2.GaussianBlur(corr,(0,0),sg);den=den+pe*cv2.GaussianBlur(tf,(0,0),sg)
lejos=cv2.distanceTransform(1-tiene,cv2.DIST_L2,5);cor=num/np.maximum(den,1e-9)[...,None]*np.exp(-(lejos/38)**2)[...,None]
# cada isla, solo con lo suyo: fuera de ellas se repite lo del borde
cor*=(1-cv2.GaussianBlur(cv2.resize(K,(h,h),interpolation=cv2.INTER_AREA),(0,0),4))[...,None]  # lo calcado ya casa
print('juntas',tiene.sum(),'corrige',np.abs(corr[tiene>0]).mean().round(3),'islas',nn-1)
out=out*np.exp(cv2.resize(np.clip(cor,-.6,.6).astype(np.float32),(H,H),interpolation=cv2.INTER_LINEAR)/2.2);out=llena(out.astype(np.float32))
cv2.imwrite(sys.argv[3],np.clip(out,0,1)*255,[cv2.IMWRITE_JPEG_QUALITY,94])
