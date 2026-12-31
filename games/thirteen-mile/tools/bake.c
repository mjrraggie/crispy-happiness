// path traced light probes for the boat: how much sky each point sees, and how sunlight bounces to it, for any sun direction
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <pthread.h>
#include <unistd.h>
typedef float F; typedef struct{F v[9],al,id;}Tri; typedef struct{F lo[3],hi[3];int l,r,a,n;}Node;
static Tri*T;static int nT;static int*ix;static Node*N;static int nN;
static F cen(int t,int a){return (T[t].v[a]+T[t].v[3+a]+T[t].v[6+a])/3;}static int ax;static int cmp(const void*a,const void*b){F x=cen(*(int*)a,ax),y=cen(*(int*)b,ax);return x<y?-1:x>y;}
static int build(int a,int n){int k=nN++;Node*q=&N[k];for(int i=0;i<3;i++){q->lo[i]=1e9;q->hi[i]=-1e9;}for(int i=a;i<a+n;i++)for(int j=0;j<9;j++){F c=T[ix[i]].v[j];if(c<q->lo[j%3])q->lo[j%3]=c;if(c>q->hi[j%3])q->hi[j%3]=c;}q->a=a;q->n=n;q->l=q->r=-1;if(n>4){ax=0;for(int i=1;i<3;i++)if(q->hi[i]-q->lo[i]>q->hi[ax]-q->lo[ax])ax=i;qsort(ix+a,n,sizeof(int),cmp);int l=build(a,n/2),r=build(a+n/2,n-n/2);N[k].l=l;N[k].r=r;}return k;}
static int hit(const F*o,const F*d,F*tm,int any){int st[64],s=0,best=-1;F inv[3]={1/d[0],1/d[1],1/d[2]};st[s++]=0;while(s){Node*q=&N[st[--s]];F a=1e-4,b=*tm;for(int i=0;i<3;i++){F t0=(q->lo[i]-o[i])*inv[i],t1=(q->hi[i]-o[i])*inv[i];if(t0>t1){F t=t0;t0=t1;t1=t;}if(t0>a)a=t0;if(t1<b)b=t1;}if(a>b)continue;if(q->l>=0){st[s++]=q->l;st[s++]=q->r;continue;}
 for(int i=q->a;i<q->a+q->n;i++){F*v=T[ix[i]].v,e1[3],e2[3],p[3],tv[3],qv[3];for(int j=0;j<3;j++){e1[j]=v[3+j]-v[j];e2[j]=v[6+j]-v[j];}p[0]=d[1]*e2[2]-d[2]*e2[1];p[1]=d[2]*e2[0]-d[0]*e2[2];p[2]=d[0]*e2[1]-d[1]*e2[0];F det=e1[0]*p[0]+e1[1]*p[1]+e1[2]*p[2];if(fabsf(det)<1e-12)continue;F iv=1/det;for(int j=0;j<3;j++)tv[j]=o[j]-v[j];F u=(tv[0]*p[0]+tv[1]*p[1]+tv[2]*p[2])*iv;if(u<0||u>1)continue;qv[0]=tv[1]*e1[2]-tv[2]*e1[1];qv[1]=tv[2]*e1[0]-tv[0]*e1[2];qv[2]=tv[0]*e1[1]-tv[1]*e1[0];F w=(d[0]*qv[0]+d[1]*qv[1]+d[2]*qv[2])*iv;if(w<0||u+w>1)continue;F t=(e2[0]*qv[0]+e2[1]*qv[1]+e2[2]*qv[2])*iv;if(t>1e-4&&t<*tm){*tm=t;best=ix[i];if(any)return best;}}}return best;}
static F rnd(unsigned*s){*s=*s*1664525u+1013904223u;return ((*s)>>8)/16777216.f;}
static void sph(unsigned*s,F*d,int up){F z=up?rnd(s):2*rnd(s)-1,a=6.2831853f*rnd(s),r=sqrtf(1-z*z);d[0]=r*cosf(a);d[1]=z;d[2]=r*sinf(a);}
#define NX 14
#define NY 14
#define NZ 32
static const F LO[3]={-1.15f,-.20f,-2.60f},HI[3]={1.15f,1.95f,2.70f};static F R[NX*NY*NZ][20];static unsigned char ok[NX*NY*NZ];static F beam[65][4];static int S=1400,next=0;static pthread_mutex_t mu=PTHREAD_MUTEX_INITIALIZER;
static void nrm(int t,F*n,const F*d){F*v=T[t].v,a[3],b[3];for(int j=0;j<3;j++){a[j]=v[3+j]-v[j];b[j]=v[6+j]-v[j];}n[0]=a[1]*b[2]-a[2]*b[1];n[1]=a[2]*b[0]-a[0]*b[2];n[2]=a[0]*b[1]-a[1]*b[0];F l=1/sqrtf(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]+1e-20f);if(n[0]*d[0]+n[1]*d[1]+n[2]*d[2]>0)l=-l;for(int j=0;j<3;j++)n[j]*=l;}
static F sky(const F*d){return d[1]>0?1.f:.22f;}
static void probe(int k){int x=k%NX,y=k/NX%NY,z=k/NX/NY;F o[3]={LO[0]+(HI[0]-LO[0])*x/(NX-1),LO[1]+(HI[1]-LO[1])*y/(NY-1),LO[2]+(HI[2]-LO[2])*z/(NZ-1)};unsigned s=k*7919u+17;
 F bi=(o[2]+2.42f)/4.92f;int in=1;if(bi<0||bi>1)in=o[1]>.9f;else{int i=(int)(bi*64);F*b=beam[i];if(o[1]<b[3]+.03f)in=0;else if(o[1]<b[2]){F v=(o[1]-b[3])/(b[2]-b[3]);F hb=b[1]+(b[0]-b[1])*v;if(fabsf(o[0])>hb-.02f)in=0;}}
 int back=0;F*C=R[k];
 for(int i=0;i<S;i++){F d[3],p[3];sph(&s,d,0);memcpy(p,o,12);F q[3];memcpy(q,d,12);F th=1,L=0,Ls[4]={0,0,0,0};int J=2;F sd[2][3];for(int j=0;j<J;j++)sph(&s,sd[j],1);F Lj[2]={0,0};
  for(int b=0;b<5;b++){F t=1e9;int h=hit(p,q,&t,0);if(h<0){L+=th*sky(q);break;}if(b==0&&T[h].id>.5f){F*v=T[h].v,a[3],c[3],n[3];for(int j=0;j<3;j++){a[j]=v[3+j]-v[j];c[j]=v[6+j]-v[j];}n[0]=a[1]*c[2]-a[2]*c[1];n[1]=a[2]*c[0]-a[0]*c[2];n[2]=a[0]*c[1]-a[1]*c[0];if(n[0]*q[0]+n[1]*q[1]+n[2]*q[2]>0)back++;}
   F n[3];nrm(h,n,q);for(int j=0;j<3;j++)p[j]+=q[j]*t+n[j]*1e-3f;th*=T[h].al;for(int j=0;j<J;j++){F c=n[0]*sd[j][0]+n[1]*sd[j][1]+n[2]*sd[j][2];if(c>0){F tt=1e9;if(hit(p,sd[j],&tt,1)<0)Lj[j]+=th*c/3.14159265f;}}
   F r[3];sph(&s,r,0);F l=0;for(int j=0;j<3;j++){q[j]=n[j]*1.0001f+r[j];l+=q[j]*q[j];}l=1/sqrtf(l+1e-12f);for(int j=0;j<3;j++)q[j]*=l;}
  F Y[4]={.282095f,.488603f*d[0],.488603f*d[1],.488603f*d[2]};F w=12.5663706f/S;for(int a=0;a<4;a++)C[a]+=L*Y[a]*w;
  // least squares in the sun direction over the upper half: Z = up*2-1 basis
  for(int j=0;j<J;j++){F B[4]={1,sd[j][0],sd[j][1]*2-1,sd[j][2]};F nb[4]={1,3,3,3};for(int a=0;a<4;a++)for(int c=0;c<4;c++)C[4+a*4+c]+=Lj[j]*Y[a]*w/J*B[c]*nb[c];}}
 if(back>S*.28)in=0;ok[k]=in;}
static void*work(void*_){for(;;){pthread_mutex_lock(&mu);int k=next++;pthread_mutex_unlock(&mu);if(k>=NX*NY*NZ)return 0;probe(k);}}
int main(){FILE*f=fopen("study/tris.bin","rb");fseek(f,0,2);nT=ftell(f)/44;rewind(f);T=malloc(nT*44);fread(T,44,nT,f);fclose(f);f=fopen("study/beam.bin","rb");fread(beam,16,65,f);fclose(f);ix=malloc(nT*4);for(int i=0;i<nT;i++)ix[i]=i;N=malloc(sizeof(Node)*nT*2);build(0,nT);
 int nt=sysconf(_SC_NPROCESSORS_ONLN);pthread_t th[64];for(int i=0;i<nt;i++)pthread_create(&th[i],0,work,0);for(int i=0;i<nt;i++)pthread_join(th[i],0);int good=0;for(int k=0;k<NX*NY*NZ;k++)good+=ok[k];
 // fill the ones buried in the boat from the nearest good ones
 for(int it=0;it<30;it++){static unsigned char o2[NX*NY*NZ];memcpy(o2,ok,sizeof ok);int left=0;for(int z=0;z<NZ;z++)for(int y=0;y<NY;y++)for(int x=0;x<NX;x++){int k=x+NX*(y+NY*z);if(ok[k])continue;F s[20]={0},w=0;for(int dz=-1;dz<=1;dz++)for(int dy=-1;dy<=1;dy++)for(int dx=-1;dx<=1;dx++){int X=x+dx,Y=y+dy,Z=z+dz;if(X<0||Y<0||Z<0||X>=NX||Y>=NY||Z>=NZ)continue;int q=X+NX*(Y+NY*Z);if(!ok[q])continue;F ww=1.f/(dx*dx+dy*dy+dz*dz);for(int c=0;c<20;c++)s[c]+=R[q][c]*ww;w+=ww;}if(w>0){for(int c=0;c<20;c++)R[k][c]=s[c]/w;o2[k]=1;}else left++;}memcpy(ok,o2,sizeof ok);if(!left)break;}
 F mx[20]={0};for(int k=0;k<NX*NY*NZ;k++)for(int c=0;c<20;c++)if(fabsf(R[k][c])>mx[c])mx[c]=fabsf(R[k][c]);
 f=fopen("game/assets/env/probes.bin","wb");fwrite(mx,4,20,f);for(int k=0;k<NX*NY*NZ;k++)for(int c=0;c<20;c++){signed char b=(signed char)lrintf(R[k][c]/(mx[c]+1e-9f)*127);fwrite(&b,1,1,f);}fclose(f);printf("tris %d probes %d good %d threads %d\nmax",nT,NX*NY*NZ,good,nt);for(int c=0;c<20;c++)printf(" %.3f",mx[c]);
 int q=7+NX*(2+NY*16);printf("\nfloor");for(int c=0;c<20;c++)printf(" %.3f",R[q][c]);q=7+NX*(13+NY*16);printf("\nhigh");for(int c=0;c<20;c++)printf(" %.3f",R[q][c]);puts("");}
