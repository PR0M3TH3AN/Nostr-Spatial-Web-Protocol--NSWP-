#include <bits/stdc++.h>
#include <thread>
#include <atomic>
using namespace std; typedef float F;
struct V{F x,y,z;V operator+(V b)const{return{x+b.x,y+b.y,z+b.z};}V operator-(V b)const{return{x-b.x,y-b.y,z-b.z};}V operator*(F s)const{return{x*s,y*s,z*s};}V operator*(V b)const{return{x*b.x,y*b.y,z*b.z};}F operator[](int i)const{return i==0?x:i==1?y:z;}};
F dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}V cr(V a,V b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}V un(V a){return a*(1/sqrt(max(1e-20f,dot(a,a))));}
struct T{V p[3],n[3];F u[3],v[3];int m;V e1,e2,g;};vector<T>t;vector<string>names;
struct N{V lo,hi;int l,r,a,b;};vector<N>bv;vector<int>id;
int build(int a,int b){N n;n.lo={1e9,1e9,1e9};n.hi={-1e9,-1e9,-1e9};for(int i=a;i<b;i++)for(V q:t[id[i]].p){n.lo={min(n.lo.x,q.x),min(n.lo.y,q.y),min(n.lo.z,q.z)};n.hi={max(n.hi.x,q.x),max(n.hi.y,q.y),max(n.hi.z,q.z)};}
 n.a=a;n.b=b;n.l=n.r=-1;int k=bv.size();bv.push_back(n);if(b-a>3){V d=n.hi-n.lo;int ax=d.x>d.y?(d.x>d.z?0:2):(d.y>d.z?1:2);int m=(a+b)/2;nth_element(id.begin()+a,id.begin()+m,id.begin()+b,[&](int i,int j){return t[i].p[0][ax]+t[i].p[1][ax]+t[i].p[2][ax]<t[j].p[0][ax]+t[j].p[1][ax]+t[j].p[2][ax];});int l=build(a,m),r=build(m,b);bv[k].l=l;bv[k].r=r;}return k;}
struct H{F d;int i;F u,v;};
bool hit(V o,V d,H&h,int skip=-1){V iv{1/d.x,1/d.y,1/d.z};int st[64],s=0;st[s++]=0;bool f=false;while(s){N&n=bv[st[--s]];F a=(n.lo.x-o.x)*iv.x,b=(n.hi.x-o.x)*iv.x,c=(n.lo.y-o.y)*iv.y,e=(n.hi.y-o.y)*iv.y,g=(n.lo.z-o.z)*iv.z,k=(n.hi.z-o.z)*iv.z;F lo=max(max(min(a,b),min(c,e)),min(g,k)),hi=min(min(max(a,b),max(c,e)),max(g,k));if(hi<max(lo,0.f)||lo>h.d)continue;if(n.l>=0){st[s++]=n.l;st[s++]=n.r;continue;}
 for(int i=n.a;i<n.b;i++){T&q=t[id[i]];V p=cr(d,q.e2);F det=dot(q.e1,p);if(fabs(det)<1e-9)continue;if(names[q.m]!="Glass"&&det<0)continue;F in=1/det;V w=o-q.p[0];F u=dot(w,p)*in;if(u<0||u>1)continue;V r=cr(w,q.e1);F v=dot(d,r)*in;if(v<0||u+v>1)continue;F D=dot(q.e2,r)*in;if(D>1e-3&&D<h.d){h={D,id[i],u,v};f=true;}}}return f;}
struct Tile{int n=0;vector<F>d;void at(F u,F v,F*o){u-=floor(u);v-=floor(v);F x=u*n-.5f,y=v*n-.5f;int i=floor(x),j=floor(y);F a=x-i,b=y-j;for(int c=0;c<6;c++){auto g=[&](int p,int q){return d[(((q+n)%n)*n+(p+n)%n)*6+c];};o[c]=(g(i,j)*(1-a)+g(i+1,j)*a)*(1-b)+(g(i,j+1)*(1-a)+g(i+1,j+1)*a)*b;}}};
map<string,Tile>tl;
struct M{V c;F rough,metal;V e;};
V lin(int h){auto f=[](F s){return s<=.04045f?s/12.92f:powf((s+.055f)/1.055f,2.4f);};return{f((h>>16&255)/255.f),f((h>>8&255)/255.f),f((h&255)/255.f)};}
M mat(const string&n,F u,F v,V p){M m{{.5,.5,.5},.52,0,{0,0,0}};if(n=="Iron")m.c=lin(0x35323a);else if(n=="Porcelain"){m.c=lin(0xf3e9cc);}else if(n=="Old brass")m={lin(0x68401c),.36,.52,{0,0,0}};else if(n=="Embers"){m.c={.08,.02,.01};m.e={3.2,.15,.05};}
 else if(n=="Linen"||n=="Walnut"){int x=int((u-floor(u))*128),y=int((v-floor(v))*128);F val;V b;if(n=="Linen"){static int W[4]={1,-1,-1,1};val=((x^y)&2)?4*W[x%4]+W[y%4]:4*W[y%4]+W[x%4];b={200,188,165};m.rough=.96;}else{F U=u-floor(u);y=y%96;F l=y+.63f*sin(6.283f*U+y*.08f)+.21f*cos(3*6.283f*U+y*.27f);val=4*sin(l*.38f)+3*cos(l*1.71f)-6*pow(.5f+.5f*sin(l*2.25f),6.f)+5*cos(y*.079f);b={86,54,40};m.rough=.68;}auto f=[&](F s){s=(s+val)/255;return powf((s+.055f)/1.055f,2.4f);};m.c={f(b.x),f(b.y),f(b.z)};}
 else if(tl.count(n)){F o[6];tl[n].at(u,v,o);m={{o[0],o[1],o[2]},max(.05f,o[3]),o[4],{0,0,0}};}return m;}
V sky(V d){F y=d.y;V c=V{.10,.115,.13}*(.35f+.65f*max(0.f,y));auto box=[&](V dir,F w,V col){F k=dot(d,un(dir));if(k>w)c=c+col*min(1.f,(k-w)/(1-w)*4);};box({.9,1.1,-.5},.86,{5.2,4.7,4.0});box({-1.2,.55,.5},.9,{1.5,1.9,2.5});box({.2,.5,1.3},.93,{2.6,2.3,1.9});box({-.4,.25,-1.2},.94,{1.4,1.6,1.9});return c;}
struct R{uint64_t s;F operator()(){s^=s<<13;s^=s>>7;s^=s<<17;return (s>>40)/16777216.f;}};
int main(int c,char**a){ifstream f(a[1]);int nm,nt;f>>nm>>nt;string s;getline(f,s);for(int i=0;i<nm;i++){getline(f,s);names.push_back(s);string g=s;replace(g.begin(),g.end(),' ','_');ifstream b(g+".tile",ios::binary);if(b){Tile k;k.n=128;k.d.resize(128*128*6);b.read((char*)k.d.data(),k.d.size()*4);tl[s]=k;}}
 t.resize(nt);for(T&q:t){f>>q.m;for(int k=0;k<3;k++)f>>q.p[k].x>>q.p[k].y>>q.p[k].z>>q.n[k].x>>q.n[k].y>>q.n[k].z>>q.u[k]>>q.v[k];q.e1=q.p[1]-q.p[0];q.e2=q.p[2]-q.p[0];q.g=un(cr(q.e1,q.e2));}
 for(int i=0;i<nt;i++)id.push_back(i);build(0,nt);
 int W=atoi(a[3]),HH=atoi(a[4]),S=atoi(a[5]);F az=atof(a[6]),el=atof(a[7]),dist=atof(a[8]),fov=atof(a[9]);V tg{(F)atof(a[10]),(F)atof(a[11]),(F)atof(a[12])};F ground=c>13?atof(a[13]):-1e9;
 az*=M_PI/180;el*=M_PI/180;V fw=un(V{-(F)(sin(az)*cos(el)),-(F)sin(el),-(F)(cos(az)*cos(el))});V eye=tg-fw*dist;V rt=un(cr(fw,{0,1,0})),up=cr(rt,fw);F k=tan(fov*M_PI/360);
 vector<V>im(W*HH);atomic<int>row{0};auto work=[&]{int y;while((y=row++)<HH)for(int x=0;x<W;x++){R r{(uint64_t)(y*W+x)*2654435761u+88172645463325252ull};for(int i=0;i<4;i++)r();V sum{0,0,0};for(int s=0;s<S;s++){F px=((x+r())/W*2-1)*k*W/HH,py=(1-(y+r())/HH*2)*k;V o=eye,d=un(fw+rt*px+up*py),th{1,1,1};V L{0,0,0};for(int b=0;b<5;b++){H h{1e9f,-1};bool w=hit(o,d,h);F gd=1e9;if(ground>-1e8&&d.y<0)gd=(ground-o.y)/d.y;
   V n,p;M m;if(!w&&gd>4e3){if(b==0){L=L+V{.035,.038,.042}*(1.1f-.5f*fabs(py/k));}else L=L+th*sky(d);break;}
   if(gd<h.d){p=o+d*gd;n={0,1,0};if(b==0){F rr=sqrt(p.x*p.x*1.6f+p.z*p.z*.8f)/520;if(r()>exp(-rr*rr)){L=L+V{.035,.038,.042}*(1.1f-.5f*fabs(py/k));break;}}F q=.5f+.25f*sin(p.x*.013f)*sin(p.z*.011f);m={V{.035,.034,.032}*(.8f+.4f*q),.85,0,{0,0,0}};}
   else{T&q=t[h.i];F u=h.u,v=h.v,z=1-u-v;p=o+d*h.d;n=un(q.n[0]*z+q.n[1]*u+q.n[2]*v);if(names[q.m]=="Glass"){if(r()<.88){o=p+d*.01;if(b<4)continue;}else{V g=q.g;if(dot(g,d)>0)g=g*-1;d=d-g*(2*dot(d,g));o=p+g*.02;continue;}}if(dot(n,d)>0)n=un(q.g);m=mat(names[q.m],q.u[0]*z+q.u[1]*u+q.u[2]*v,q.v[0]*z+q.v[1]*u+q.v[2]*v,p);}
   L=L+th*m.e;V f0=V{.04,.04,.04}*(1-m.metal)+m.c*m.metal;F ct=max(0.f,-dot(n,d));F fr=powf(1-ct,5);V Fz=f0+(V{1,1,1}-f0)*(fr*(1-m.rough*.7f));F ps=min(.95f,max(.12f,(Fz.x+Fz.y+Fz.z)/3));
   F r1=r(),r2=r();V tt=un(fabs(n.y)<.9?cr(n,{0,1,0}):cr(n,{1,0,0})),bb=cr(n,tt);
   if(r()<ps){F al=m.rough*m.rough;F c2=sqrt((1-r2)/(1+(al*al-1)*r2)),s2=sqrt(max(0.f,1-c2*c2));V hh=un(tt*(s2*cos(6.2832f*r1))+bb*(s2*sin(6.2832f*r1))+n*c2);V nd=d-hh*(2*dot(d,hh));if(dot(nd,n)<=0)break;th=th*Fz*(1/ps);d=un(nd);}
   else{F q=sqrt(r2);d=un(tt*(q*cos(6.2832f*r1))+bb*(q*sin(6.2832f*r1))+n*sqrt(1-r2));th=th*m.c*((1-m.metal)/(1-ps));}
   o=p+n*.03;}
   F mx=max(L.x,max(L.y,L.z));if(mx>12)L=L*(12/mx);sum=sum+L;}im[y*W+x]=sum*(1.f/S);}};
 vector<thread>tr;for(int i=0;i<4;i++)tr.emplace_back(work);for(auto&q:tr)q.join();
 ofstream o(a[2],ios::binary);o<<"P6\n"<<W<<" "<<HH<<"\n255\n";for(V q:im){auto g=[](F x){x*=1.25f;x=x*(2.51f*x+.03f)/(x*(2.43f*x+.59f)+.14f);x=min(1.f,max(0.f,x));return (unsigned char)(255*powf(x,1/2.2f)+.5f);};unsigned char b[3]={g(q.x),g(q.y),g(q.z)};o.write((char*)b,3);}}
