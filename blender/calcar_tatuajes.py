"""
Los tatuajes, en su capa: cuerpo/tatuajes.png, que luchador.py pone encima de la piel (gris medio, sin tinta; si falta el archivo, sale sin ellos).

    python blender/calcar_tatuajes.py malla.json brazos.jpg costado.jpg blender/cuerpo/piel.jpg blender/cuerpo/tatuajes.png     (numpy, scipy y opencv)

`malla.json`: el cuerpo de pie, con los brazos caídos, visto de espaldas (como el de calcar_piel.py). Las dos imágenes son privadas: no se suben.
Los de los brazos se pegan como una pegatina (`extiende`): la piel se extiende en plano sin estirarla y el dibujo va tal cual.
Hay que repetirlo si cambian la forma del cuerpo o piel.jpg.
"""
import json,sys,numpy as np,cv2
d=json.load(open(sys.argv[1]));a=lambda k,n:np.array(d[k]).reshape(-1,n)
X,W,U,B,I=a('X',3),a('W',3),a('U',2),a('B',3),a('I',3);ojo=np.array(d['ojo']);H=4096
print('reposo x',B[:,0].min(),B[:,0].max(),'mano y',B[np.abs(B[:,0])>.6][:,1].mean() if (np.abs(B[:,0])>.6).any() else B[np.argmax(B[:,0])])
foto=cv2.imread(sys.argv[2]).astype(np.float32)/255;F=foto.shape[1]/1659
BR=[dict(n='rey',lado=-1,codo=1290,mcodo=818,
  eje=235,medio=123,sale=0,centro=(212,947),fuera=[(600,150),(689,135),(768,114),(807,105),(886,114),(1004,116),(1063,108),(1102,94),(1200,50),(1290,30)],
  dentro=[(1000,368),(1044,362),(1122,342),(1181,318),(1233,303),(1290,290)],
  poli=[(150,690),(165,678),(195,682),(212,715),(210,800),(222,812),(240,834),(264,855),(287,878),(298,899),(335,898),(335,919),(298,924),(288,948),(281,966),(290,970),(312,970),(313,990),(306,1000),(306,1075),(307,1120),(291,1170),(245,1190),(236,1205),(190,1216),(150,1205),(116,1165),(114,1060),(98,1040),(98,995),(120,985),(100,870),(102,815),(122,812),(130,740)]),
 dict(n='dama',lado=1,codo=1380,mcodo=822,
  eje=1380,medio=119,sale=0,centro=(1392,1050),fuera=[(620,1458),(716,1475),(788,1497),(860,1502),(956,1499),(1052,1490),(1100,1490),(1148,1506),(1172,1516),(1380,1570)],
  dentro=[(1052,1241),(1100,1252),(1196,1279),(1292,1303),(1380,1325)],
  poli=[(1336,790),(1355,780),(1418,786),(1424,822),(1424,860),(1440,850),(1452,812),(1464,790),(1482,796),(1482,840),(1462,868),(1461,915),(1449,975),(1466,1060),(1480,1130),(1512,1225),(1505,1240),(1503,1275),(1480,1300),(1420,1314),(1380,1300),(1345,1285),(1300,1255),(1300,1225),(1340,1090),(1372,990),(1360,950),(1272,930),(1265,914),(1364,922),(1366,890),(1352,840),(1338,825)])]
tapa=np.zeros(foto.shape[:2],np.uint8)
def tinta(b):
    """Lo que la tinta cambia el color de la piel: la foto entre la piel de alrededor, sin la luz."""
    m=np.zeros(foto.shape[:2],np.uint8);cv2.fillPoly(m,[np.int32(np.array(b['poli'])*F)],1)
    ys=np.arange(foto.shape[0]);o=np.interp(ys/F,*zip(*b['fuera']))*F
    xx=np.arange(foto.shape[1])[None];hacia=-b['lado'];dist=(xx-o[:,None])*hacia
    # dentro del brazo, sin el pecho ni la axila
    lim=np.interp(ys/F,*zip(*( [(600,215),(700,240),(768,280),(827,322),(886,336),(960,352)]+b['dentro'] if b['lado']<0 else [(620,1385),(700,1370),(780,1345),(850,1300),(900,1275),(960,1262),(1000,1250)]+b['dentro'])))*F
    brazo=(dist>5)&((lim[:,None]-xx)*hacia>8)
    fuera=(brazo&(cv2.dilate(m,np.ones((13,13)))==0)).astype(np.float32)
    L=np.log(np.maximum(foto,.02));num=0;den=0
    for s,p in((10,1),(28,.02),(80,.0004)):
        num=num+p*cv2.GaussianBlur(L*fuera[...,None],(0,0),s);den=den+p*cv2.GaussianBlur(fuera,(0,0),s)
    piel=num/np.maximum(den,1e-9)[...,None]  # La de al lado, con su sombra: sirve para saber qué es tinta.
    d1=np.abs(cv2.GaussianBlur(L-piel,(0,0),.8)).max(2);dentro=(m>0)&brazo&(dist>5)
    t=((d1>.17)&dentro).astype(np.uint8);t=cv2.morphologyEx(t,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))
    n,et,es,_=cv2.connectedComponentsWithStats(t)
    for k in range(1,n):
        if es[k,4]<120:t[et==k]=0
    n,et,es,_=cv2.connectedComponentsWithStats(1-t,connectivity=4)  # Huecos: si son piel, siguen siéndolo.
    for k in range(1,n):
        z=et==k
        if es[k,4]<20000 and (es[k,4]<25 or d1[z].mean()>.085):t[z]=1
    alfa=cv2.GaussianBlur(t.astype(np.float32),(0,0),.9)
    # Dentro, los colores de la foto con más luz y algo menos cálidos; de la sombra del brazo, solo la mitad.
    cerca=(cv2.dilate(m,np.ones((91,91)))>0)&(fuera>0);fija=np.median(L[cerca],0);sombra=np.clip(piel.mean(2)-fija.mean(),-.6,.35)*.5
    mod=np.log(np.array([.52,.62,.80]));g=mod-fija;g=LUZ*g.mean()+FRIO*(g-g.mean())
    q=L-sombra[...,None]+g;gris=q.mean(2,keepdims=True);q=gris+(q-gris)*1.06
    print(b['n'],'piel',np.exp(fija).round(2),'sube',np.exp(g).round(2))
    sal=(q-mod)*alfa[...,None]
    if b['lado']>0:  # La espada de arriba cae en el borde del brazo de la foto: se repasa por su línea, con hoja clara y filo oscuro.
        for gr_,col in ((4.6,(.17,.19,.22)),(1.7,(.52,.58,.62))):
            c4=np.zeros(foto.shape[:2],np.uint8);p=lambda x,y:(int(x*F*16),int(y*F*16))
            cv2.fillPoly(c4,[np.array([p(1475-gr_/2/F,790),p(1475+gr_/2/F,790),p(1470+gr_/3/F,712),p(1468.5,694),p(1470-gr_/3/F,712)],np.int32)],255,cv2.LINE_AA,4)
            al=cv2.GaussianBlur(c4.astype(np.float32)/255,(0,0),.6)[...,None];sal=sal*(1-al)+(np.log(np.array(col))-mod)*al;alfa=np.maximum(alfa,al[...,0])
    return np.dstack((sal,alfa)).astype(np.float32)
c=np.cross(W[I[:,1]]-W[I[:,0]],W[I[:,2]]-W[I[:,0]]);_,inv=np.unique(np.round(B*5000).astype(int),axis=0,return_inverse=True);inv=inv.ravel()
N=np.zeros((inv.max()+1,3))
for k in range(3):np.add.at(N,inv[I[:,k]],c)
N=N[inv];N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9);v=ojo-W;v/=np.linalg.norm(v,axis=1,keepdims=True);cara=(N*v).sum(1)
def extiende(k0,T,de,radio=.165):
    from scipy.sparse import coo_matrix,csr_matrix
    from scipy.sparse.csgraph import dijkstra,connected_components
    from scipy.sparse.linalg import factorized
    ni=inv.max()+1;V=np.zeros((ni,3));V[inv]=W;t=inv[T];t=t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2])];T=T[(inv[T][:,0]!=inv[T][:,1])&(inv[T][:,1]!=inv[T][:,2])&(inv[T][:,0]!=inv[T][:,2])]
    e=np.concatenate((t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]));l=np.linalg.norm(V[e[:,0]]-V[e[:,1]],axis=1)
    G=coo_matrix((l,(e[:,0],e[:,1])),shape=(ni,ni)).tocsr();G=G.maximum(G.T);dis=dijkstra(G,indices=inv[k0])
    sirve=(dis[t].max(1)<radio);t,T=t[sirve],T[sirve];ids,tt=np.unique(t,return_inverse=True);tt=tt.reshape(-1,3);n=len(ids);P=V[ids]
    # Cada triángulo, en su plano; se busca el desplegado que menos los cambia.
    p=P[tt];x=p[:,1]-p[:,0];lx=np.linalg.norm(x,axis=1);x/=lx[:,None];nn=np.cross(x,p[:,2]-p[:,0]);ar=np.linalg.norm(nn,axis=1);nn/=ar[:,None];y=np.cross(nn,x)
    q=np.zeros((len(tt),3,2));q[:,1,0]=lx;q[:,2,0]=((p[:,2]-p[:,0])*x).sum(1);q[:,2,1]=((p[:,2]-p[:,0])*y).sum(1)
    cot=np.zeros((len(tt),3))
    for a in range(3):
        u=q[:,(a+1)%3]-q[:,a];v=q[:,(a+2)%3]-q[:,a];cot[:,a]=np.clip((u*v).sum(1)/np.abs(u[:,0]*v[:,1]-u[:,1]*v[:,0]),.02,20)
    f,c_,w=[],[],[]
    for a in range(3):f.append(tt[:,(a+1)%3]);c_.append(tt[:,(a+2)%3]);w.append(cot[:,a])
    f,c_,w=map(np.concatenate,(f,c_,w));A=coo_matrix((w,(f,c_)),shape=(n,n)).tocsr();A=A+A.T;Lp=csr_matrix((np.asarray(A.sum(1)).ravel(),(range(n),range(n))),shape=(n,n))-A
    c0=np.nonzero(ids==inv[k0])[0][0];Lp=Lp+coo_matrix(([1e3],([c0],[c0])),shape=(n,n));res=factorized(Lp.tocsc())
    # De partida, el giro alrededor del brazo; así ya sale del derecho y sin pliegues.
    N0=N[k0];h=np.cross([0,1,0],N0);h/=np.linalg.norm(h);v=np.cross(N0,h);eje=P.mean(0);d_=P-eje;alt=d_[:,1];rr=d_-np.outer(alt,[0,1,0]);rr-=np.outer(alt,np.polyfit(alt,rr@h,1)[0]*h+np.polyfit(alt,rr@np.cross(h,[0,1,0]),1)[0]*np.cross(h,[0,1,0]))
    fr=np.cross(h,[0,1,0]);uv=np.stack((np.arctan2(rr@h,rr@fr)*np.median(np.linalg.norm(rr,axis=1)),alt),1);uv-=uv[c0]
    for _ in range(120):
        g=uv[tt];M=np.zeros((len(tt),2,2))
        for a in range(3):
            i_,j_=(a+1)%3,(a+2)%3;M+=cot[:,a,None,None]*np.einsum('ni,nj->nij',g[:,i_]-g[:,j_],q[:,i_]-q[:,j_])
        an=np.arctan2(M[:,1,0]-M[:,0,1],M[:,0,0]+M[:,1,1]);R=np.stack((np.cos(an),-np.sin(an),np.sin(an),np.cos(an)),1).reshape(-1,2,2);B_=np.zeros((n,2))
        for a in range(3):
            i_,j_=(a+1)%3,(a+2)%3;d=cot[:,a,None]*np.einsum('nij,nj->ni',R,q[:,i_]-q[:,j_]);np.add.at(B_,tt[:,i_],d);np.add.at(B_,tt[:,j_],-d)
        uv=np.stack((res(B_[:,0]),res(B_[:,1])),1);uv-=uv[c0]
    # Derecho: arriba en el plano, arriba en el brazo visto desde atrás.
    ce=np.linalg.norm(P-P[c0],axis=1)<.03;d3=P[ce]-P[c0];a3=np.stack((d3@h,d3@v),1);M=uv[ce].T@a3;an=np.arctan2(M[0,1]-M[1,0],M[0,0]+M[1,1]);uv=uv@np.array([[np.cos(an),np.sin(an)],[-np.sin(an),np.cos(an)]])
    g=uv[tt];l0=np.linalg.norm(q[:,1]-q[:,2],axis=1);l1=np.linalg.norm(g[:,1]-g[:,2],axis=1);D=np.cross(np.pad(g[:,1]-g[:,0],((0,0),(0,1))),np.pad(g[:,2]-g[:,0],((0,0),(0,1))))[:,2]
    print('estira',np.percentile(l1/l0,[5,50,95]).round(3),'del reves',(D<0).mean().round(4),'giro',np.degrees(an).round(1))
    pl=np.full((ni,2),9.);pl[ids]=uv;return pl[inv],T
near=X[:,2];PROF=np.ptp(X[:,2])*.03;print('prof',np.ptp(X[:,2]),PROF);K=.470;LUZ,FRIO=1.0,.45
sale=np.zeros((H,H,4),np.float32);pint=np.zeros((H,H),np.float32)
for b in BR:
    r=tinta(b)
    # Los vértices del brazo: en reposo, más allá del hombro.
    izq=np.sign(np.median(B[X[:,0]<250][:,0])) if b['lado']<0 else np.sign(np.median(B[X[:,0]>780][:,0]))
    if b['lado']<0:izq_rey=izq
    br=(B[:,0]*izq>.20)
    q=br&(X[:,1]>520)&(X[:,1]<900);xs=X[q];filas=np.arange(520,900,6);o=[];w=[]
    for f in filas:
        z=xs[np.abs(xs[:,1]-f)<7,0];o.append(z.min() if b['lado']<0 else z.max());w.append(z.max()-z.min())
    o=cv2.GaussianBlur(np.float32(o)[:,None],(1,9),2,borderType=cv2.BORDER_REPLICATE).ravel()
    print(b['n'],'ancho modelo',np.round(w[::8]),'foto*K',[round(abs(np.interp(p,*zip(*b['fuera']))-np.interp(p,*zip(*b['dentro'])))*K) for p in(1050,1100,1200)])
    my0=b['mcodo']-(b['codo']-b['centro'][1])*.446;mc=np.interp(my0,filas,o)-b['lado']*np.interp(my0,filas,w)/2;mc+=b['lado']*b['sale'];print('centro',mc,my0)
    T=I[br[I].all(1)&(cara[I].max(1)>0)&(X[I][:,:,1].max(1)>480)&(X[I][:,:,1].min(1)<900)]
    ln_=np.polyfit(filas,o-b['lado']*np.array(w)/2,1);print('inclina',ln_[0].round(3))
    # Como una pegatina: la piel de la zona se extiende en plano sin estirarla (ARAP) y el dibujo se pone tal cual.
    at=(ojo-W[br].mean(0))*[1,0,1];at/=np.linalg.norm(at);de=np.cross([0,1,0],at);PM=np.ptp(X[br][:,0])/np.ptp(W[br]@de)
    mxc=mc+(b['centro'][0]-b['eje'])*.47*1.15;z=br&(cara>.3);k0=np.nonzero(z)[0][np.argmin(np.hypot(X[z,0]-mxc,X[z,1]-my0))]
    pl,zona=extiende(k0,I[br[I].all(1)&(X[I][:,:,1].min(1)>505)&(X[I][:,:,1].max(1)<850)],de);T=zona
    print('px por metro',PM.round(),'zona',len(T))
    for t in T:
        u=U[t]*H;a0=np.floor(u.min(0)).astype(int)-1;a1=np.ceil(u.max(0)).astype(int)+2
        gx,gy=np.meshgrid(np.arange(a0[0],a1[0])+.5,np.arange(a0[1],a1[1])+.5);e1,e2=u[1]-u[0],u[2]-u[0];D=e1[0]*e2[1]-e1[1]*e2[0]
        if abs(D)<1e-9:continue
        px,py=gx-u[0,0],gy-u[0,1];g=(px*e2[1]-py*e2[0])/D;h=(e1[0]*py-e1[1]*px)/D;e=1-g-h;m=(e>-.15)&(g>-.15)&(h>-.15)
        if not m.any():continue
        mz=lambda A:e*A[t[0]]+g*A[t[1]]+h*A[t[2]]
        mx,my,ca=mz(X[:,0]),mz(X[:,1]),mz(cara)
        # Se rodea el brazo midiendo sobre la piel, en la foto y en el modelo: ni estirado ni torcido por ningún lado.
        fx=b['centro'][0]+mz(pl[:,0])*PM/K;fy=b['centro'][1]-mz(pl[:,1])*PM/K;ve=np.ones_like(fx)
        z=cv2.remap(r,np.float32(fx*F),np.float32(fy*F),cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT)*ve[...,None]
        ii,jj=gy[m].astype(int),gx[m].astype(int);sale[ii,jj]=z[m];pint[ii,jj]=1
# El costado: la foto es de un espejo y se le da la vuelta. Se mide a lo largo de la línea que hacen las letras.
ft=cv2.imread(sys.argv[3]).astype(np.float32)/255
f2=ft.shape[1]/1999;print('costado',ft.shape);ln=[(200,1248),(300,1240),(400,1222),(500,1215),(600,1193),(700,1177),(800,1160),(900,1140),(980,1122),(1045,1108)]
yy,xx=np.mgrid[0:ft.shape[0],0:ft.shape[1]].astype(np.float32);cen=np.interp(yy[:,0]/f2,*zip(*ln))*f2
L=np.log(np.maximum(cv2.GaussianBlur(ft,(0,0),.6),.02));gr=L.mean(2);zona=((np.abs(xx-cen[:,None])<62*f2)&(yy>198*f2)&(yy<1042*f2))
osc=gr-cv2.GaussianBlur(cv2.dilate(gr,np.ones((int(45*f2)|1,)*2)),(0,0),12*f2)
letra=np.clip((-osc-.42)/.45,0,1)*cv2.GaussianBlur(zona.astype(np.float32),(0,0),3)
lado=-izq_rey;M=.40/830
q=(B[:,0]*lado>.05)&(B[:,0]*lado<.24)
for (A0) in (1.32,1.2,1.1):
    z=B[q&(np.abs(B[:,1]-A0)<.012)&(N[:,0]*0==0)];print('costado',A0,'x',(z[:,0]*lado).max().round(3),'z',z[:,2].min().round(3),z[:,2].max().round(3))
ALTO,Z0,Z1=1.368,-.012,.004
Nb=np.zeros((inv.max()+1,3));cb=np.cross(B[I[:,1]]-B[I[:,0]],B[I[:,2]]-B[I[:,0]])
for k in range(3):np.add.at(Nb,inv[I[:,k]],cb)
Nb=Nb[inv];Nb/=np.maximum(np.linalg.norm(Nb,axis=1,keepdims=True),1e-9)
T=I[q[I].all(1)&((Nb[I][:,:,0]*lado).min(1)>.25)&(B[I][:,:,1].max(1)>.88)&(B[I][:,:,1].min(1)<1.40)]
print('triangulos',len(T))
for t in T:
    u=U[t]*H;a0=np.floor(u.min(0)).astype(int)-1;a1=np.ceil(u.max(0)).astype(int)+2
    gx,gy=np.meshgrid(np.arange(a0[0],a1[0])+.5,np.arange(a0[1],a1[1])+.5);e1,e2=u[1]-u[0],u[2]-u[0];D=e1[0]*e2[1]-e1[1]*e2[0]
    if abs(D)<1e-9:continue
    px,py=gx-u[0,0],gy-u[0,1];g=(px*e2[1]-py*e2[0])/D;h=(e1[0]*py-e1[1]*px)/D;e=1-g-h;m=(e>-.15)&(g>-.15)&(h>-.15)
    if not m.any():continue
    mz=lambda A:e*A[t[0]]+g*A[t[1]]+h*A[t[2]]
    y,z=mz(B[:,1]),mz(B[:,2]);py_=205+(ALTO-y)/M;k=np.clip((ALTO-y)/.4,0,1)
    fx=np.interp(py_,*zip(*ln))-(z-(Z0+(Z1-Z0)*k))/M   # Vista del revés: hacia el vientre, a la izquierda.
    v_=cv2.remap(letra,np.float32(fx*f2),np.float32(py_*f2),cv2.INTER_AREA,borderMode=cv2.BORDER_CONSTANT)
    ii,jj=gy[m].astype(int),gx[m].astype(int);sale[ii,jj,:3]+=(v_[...,None]*np.log(np.array([.36,.33,.22])))[m]
# Debajo de la tinta, la piel lisa: el vello y las sombras que trae pintados la emborronan (el pelo suelto sigue encima).
base=cv2.imread(sys.argv[4]).astype(np.float32)/255
al=np.clip(sale[...,3],0,1);sale=sale[...,:3];lb=np.log(np.maximum(base,.03));hay=(al>.5).astype(np.float32)
lisa=cv2.GaussianBlur(np.log(np.percentile(base[al>.5],60,axis=0))[None,None]*np.ones_like(base),(0,0),1)
bl_=cv2.GaussianBlur(lb*hay[...,None],(0,0),60)/np.maximum(cv2.GaussianBlur(hay,(0,0),60),1e-3)[...,None]
sale+=(.80*(.5*lisa+.5*bl_-lb))*al[...,None]
print('pintado',pint.mean().round(4),'tinta',(np.abs(sale).max(2)>.1).mean().round(4))
cv2.imwrite(sys.argv[5],np.clip(np.sqrt(np.exp(np.clip(sale,-4,1.38))/4)*255,0,255).round())
