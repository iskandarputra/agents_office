// Rain on the windows. A drop is a small lens: it shows the street outside upside down, bright at the bottom and dark at its rim.
// Most sit still, dry up and come back. A few run down in fits and starts and wipe a track into the thin wet film.
// Everything is measured in metres on the glass, so drops have their true size from near and far.
export const RAIN = `
      uniform float rain,time,day,cloud; uniform sampler2D dayT,duskT,skyT; uniform vec3 from;
      float rh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec2 rh2(vec2 p){ return vec2(rh(p),rh(p+57.31)); }
      float rn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(rh(i),rh(i+vec2(1,0)),f.x),mix(rh(i+vec2(0,1)),rh(i+vec2(1,1)),f.x),f.y); }
      // what is outside in one direction, as in the view (room.js). lod: how blurred
      vec3 street(vec3 at, vec3 d, float lod){ vec3 n=normalize(at+d*68.-from);
        vec2 uv=vec2(.5-atan(n.x,max(n.z,.02))/3.14159265,asin(clamp(n.y,-.7,.7))/1.57079633+.5);
        vec3 k=textureLod(duskT,uv,lod).rgb*1.15, c=mix(k,textureLod(dayT,uv,lod).rgb*mix(3.2,1.65,cloud),day);
        c=mix(c,vec3(dot(c,vec3(.299,.587,.114)))*vec3(.92,.96,1.03),cloud*.45);
        vec3 s=mix(k*1.05+vec3(.05,.035,.04),mix(vec3(1.25,1.34,1.45),vec3(1.75,1.83,1.95),smoothstep(0.,.6,n.y)),day);
        return mix(c,s,smoothstep(.01,.4,textureLod(skyT,uv,lod).r)); }
      // the drops that count here: the slope of the water in xy, how much of it covers this point in z
      void put(inout vec3 o, vec2 q, float r, float px){ float l=length(q)/r; if(l<1.3){ float m=1.-smoothstep(1.-min(px/r,.6),1.+min(px/r,.3),l); if(m>o.z) o=vec3(q/r,m); } }
      void beads(inout vec3 o, vec2 p, float cell, float much, float px, float seed){
        float fade=smoothstep(.55,.2,px/cell*2.2); if(fade<=0.) return;
        mat2 T=mat2(cos(seed),sin(seed),-sin(seed),cos(seed)); vec2 g=T*p/cell,i=floor(g); // each layer turned another way, so that no rows show
        vec2 a=rh2(i+seed); float s=rh(i+seed+11.7); if(s>much) return;
        float k=time*(.012+.02*a.x)+a.y*7., age=fract(k); vec2 b=rh2(i+seed+floor(k)*3.1);
        float z=.1+.24*b.x*b.x, r=cell*z*smoothstep(0.,.04,age)*(1.-.55*smoothstep(.55,1.,age));
        vec2 q=((fract(g)-.5-(rh2(i+seed+floor(k)*5.3)-.5)*(1.-z*2.6))*T)*cell; // never over the edge of its place
        // round where small, slightly sagging and uneven where large
        q.y*=1.-.16*b.x; q.x*=1.+.22*b.x*(q.y/max(r,1e-5)); float w=atan(q.y,q.x); q*=1.+.09*sin(w*2.+a.x*6.3)+.05*sin(w*3.+a.y*6.3);
        vec3 t=vec3(0.); put(t,q,r,px); t.z*=fade; if(t.z>o.z) o=t; }
      float way(float y, float s){ return sin(y*3.1+s*6.3)*.012+sin(y*8.7+s*17.)*.005+sin(y*23.+s*31.)*.0016; }
      // returns how much of the film is wiped away
      float runs(inout vec3 o, vec2 p, float wide, float px, float seed){
        float id=floor(p.x/wide), s=rh(vec2(id,seed)), v=.03+.09*rh(vec2(id,seed+3.)), w=.5+s*.8, len=1.5+1.6*rh(vec2(id,seed+5.));
        float y=p.y+v*(time+.93*sin(time*w+s*6.3)/w)+s*9.; float cy=floor(y/len), f=y-cy*len-.1; float e=rh(vec2(id,cy+seed)); if(e>.62) return 0.;
        float x=p.x-(id+.5+(e-.31)*.5)*wide-way(p.y,s+e), r=.0036+.0042*rh(vec2(cy,id+seed));
        // the drop, longer behind than in front
        put(o,vec2(x*(1.+.45*clamp(f/r*.4,0.,1.)),f*(f>0.?.52:.92)),r,px);
        float up=smoothstep(0.,.02,f), old=1.-smoothstep(.15,len-.35,f);
        // small ones that stay behind on its way
        float c=.013+.008*e, j=floor(p.y/c), b=rh(vec2(j,id+cy*7.)); if(b>.4&&f>r*2.){ put(o,vec2(x-(b-.7)*.003,(fract(p.y/c)-.5-(b-.7)*.3)*c*.85),(.0008+.0017*(b-.4))*(.45+.55*old)*1.4,px); }
        return up*old*(1.-smoothstep(r*.55,r*1.05+px,abs(x))); }
      vec4 wet(vec3 w, vec3 v){ vec2 p=w.xy; float px=max(length(fwidth(p))*.7,1e-5); vec3 o=vec3(0.);
        beads(o,p,.0075,.62,px,3.); beads(o,p+.0031,.016,.5,px,19.); beads(o,p+.0083,.034,.3,px,41.);
        float track=max(runs(o,p,.13,px,71.),runs(o,p+.057,.21,px,97.));
        // the film: thicker low down and in patches
        float film=(.26+.3*rn2(p*vec2(2.1,1.3))+.12*rn2(p*9.))*mix(1.,.75,smoothstep(.2,2.6,p.y))*(1.-track);
        vec3 c=street(w,normalize(v+vec3(rn2(p*70.)-.5,rn2(p*70.+9.)-.5,0.)*.03),3.6)*.97+vec3(.012,.014,.016);
        vec4 k=vec4(c,film);
        if(o.z>0.){ float l=min(length(o.xy),1.), bend=l*(.55+.75*l*l); vec2 t=o.xy/max(l,1e-3)*bend;
          // looking through its upper half you see down, and the other way round
          vec3 q=street(w,normalize(v+vec3(-t*vec2(.95,.8),0.)),clamp(log2(1100.*px/.004),1.,6.));
          q*=mix(1.06,.3,smoothstep(.62,1.,l)); q+=vec3(.5,.54,.6)*mix(.12,1.,day)*smoothstep(.34,.0,length(o.xy-vec2(-.34,.42)))*.55;
          k=mix(k,vec4(q,.94),o.z); }
        return k; }`;
