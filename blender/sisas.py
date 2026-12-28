"""python blender/sisas.py CARPETA blender/cuerpo/sisas.npz (necesita numpy; no es de Blender). En CARPETA, alzado.json, delante.json y gloria.json:
la malla del cuerpo en el juego (sitio W, reposo B, caras I) y sus huesos (H; K, el del pecho). Hay que repetirlo si cambian el cuerpo o la celebración."""
# De los volcados del juego: la carne con los brazos en cruz, por delante y celebrando, y lo que mueve cada hueso. En los ejes de Blender.
import json,sys,numpy as np
S,sale=sys.argv[1:];q={}
E=np.array([[1,0,0,0],[0,0,-1,0],[0,1,0,0],[0,0,0,1.]])
for n in('alzado','delante','gloria'):
    d=json.load(open(f'{S}/{n}.json'));W=np.array(d['W']).reshape(-1,3);B=np.array(d['B']).reshape(-1,3)
    T=np.eye(4);T[:3,3]=-np.array(d['K']).reshape(4,4).T[:3,3]
    q[n]=((E@T@np.c_[W,np.ones(len(W))].T).T[:,:3]).astype(np.float32)
    k=sorted(d['H']);q[n+'_huesos']=np.array([E@T@np.array(d['H'][x]).reshape(4,4).T@E.T for x in k]).astype(np.float32);q['nombres']=np.array(k)
    q['reposo']=((E@np.c_[B,np.ones(len(B))].T).T[:,:3]).astype(np.float32);q['caras']=np.array(d['I'],np.int32).reshape(-1,3);print(n,[round(x,2) for x in d['inf']])
# El cuerpo sube 8 cm al final del montaje (SUBE, en luchador.py); la camiseta se hace antes.
SUBE=.08;q['reposo'][:,2]-=SUBE;T=np.eye(4);T[2,3]=SUBE
for n in('alzado','delante','gloria'):q[n+'_huesos']=(q[n+'_huesos'].astype(float)@T).astype(np.float32)
np.savez_compressed(sale,**q)
