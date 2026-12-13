const scene=document.querySelector('a-scene'), garden=document.querySelector('#garden');
const note=document.querySelector('#status');
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
async function start(){
 const spec=await (await fetch('camera.json')).json();
 scene.renderer.shadowMap.enabled=true;
 scene.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 const camera=document.querySelector('#eye').getObject3D('camera');
 const base=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(new THREE.Matrix4().set(...spec.matrix)));
 const initial=new THREE.Euler().setFromQuaternion(base,'YXZ');
 camera.position.fromArray(spec.position);
 const openingYaw=1.45;
 let yaw=openingYaw,pitch=0,zoom=1,drag=null;
 const openingDepth=-.30;
 let goalYaw=openingYaw,goalPitch=0,goalZoom=1,side=0,depth=openingDepth;
 const held=new Set();
 const origin=camera.position.clone();
 const right=new THREE.Vector3(1,0,0).applyQuaternion(base);right.y=0;right.normalize();
 const forward=new THREE.Vector3(0,1,0).cross(right);
 const canvas=scene.canvas, rad=Math.PI/180;
 function update(){
   camera.rotation.set(initial.x+pitch*rad,initial.y+yaw*rad,initial.z,'YXZ');
   camera.position.copy(origin).addScaledVector(right,side).addScaledVector(forward,depth);
   const aspect=canvas.clientWidth/canvas.clientHeight;
   camera.fov=2*Math.atan(Math.tan(spec.fov*rad/2)*Math.min(1,16/9/aspect)/zoom)/rad;
   camera.updateProjectionMatrix();
 }
 function turn(x,y){goalYaw=clamp(goalYaw+x,-4,4);goalPitch=clamp(goalPitch+y,-1.6,1.6)}
 let previous=performance.now();
 let moveGarden;
 let lastShadowUpdate = -Infinity;
 const shadows = scene.renderer.shadowMap;
 function animate(now){
   const dt=Math.min(.05,(now-previous)/1000);previous=now;
   if(moveGarden){
     moveGarden(dt);
     // Only slow garden animations move the shadows. Camera input remains full rate.
     if(now-lastShadowUpdate >= 1000/24){
       shadows.needsUpdate=true;
       lastShadowUpdate=now;
     }
   }
   const ease=1-Math.exp(-10*dt);
   yaw+=(goalYaw-yaw)*ease; pitch+=(goalPitch-pitch)*ease; zoom+=(goalZoom-zoom)*ease;
   if(!art.open){
     side=clamp(side+dt*.45*(Number(held.has('ArrowRight')||held.has('d'))-Number(held.has('ArrowLeft')||held.has('a'))),-.22,.22);
     depth=clamp(depth+dt*.45*(Number(held.has('ArrowUp')||held.has('w'))-Number(held.has('ArrowDown')||held.has('s'))),openingDepth,.36);
   }
   update();requestAnimationFrame(animate);
 }
 requestAnimationFrame(animate);
 update();scene.addEventListener('rendererresize',update);
 window.addEventListener('resize',()=>requestAnimationFrame(update));
 canvas.onpointerdown=e=>{if(drag||e.button!==0)return;canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,prevX:e.clientX,prevY:e.clientY,moved:false}};
 canvas.onpointermove=e=>{
   if(!drag||e.pointerId!==drag.id)return;
   drag.moved ||= Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5;
   if(drag.moved){turn((e.clientX-drag.prevX)*.026,(e.clientY-drag.prevY)*.026);drag.prevX=e.clientX;drag.prevY=e.clientY}
 };
 canvas.onpointercancel=()=>drag=null;
 canvas.onpointerup=e=>{
   if(!drag||e.pointerId!==drag.id)return;
   const tap=!drag.moved;drag=null;
   const root=garden.getObject3D('mesh');if(!tap||!root)return;
   const rect=canvas.getBoundingClientRect(),ray=new THREE.Raycaster();
   ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera);
   let object=ray.intersectObject(root,true)[0]?.object;
   while(object){if(object.name==='greencat'){openCat();break}object=object.parent}
 };
 canvas.addEventListener('wheel',e=>{e.preventDefault();const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);goalZoom=clamp(goalZoom*Math.exp(-clamp(pixels,-240,240)*.00085),1,2.2)},{passive:false});
 const keys=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','w','a','s','d']);
 window.addEventListener('keydown',e=>{if(!art.open&&keys.has(e.key)){e.preventDefault();held.add(e.key)}});
 window.addEventListener('keyup',e=>held.delete(e.key));
 window.addEventListener('blur',()=>held.clear());
 garden.addEventListener('model-loaded',()=>{
   const openingPosition=origin.clone().addScaledVector(forward,openingDepth);
   garden.getObject3D('mesh').traverse(o=>{
     if(!o.isMesh)return;
     const backdrop=o.name.startsWith('柱体')&&[].concat(o.material).some(m=>m.map && m.name==='材质');
     if(backdrop){
       // Push the painted sky into the distance while keeping its opening projection.
       const eye=o.parent.worldToLocal(openingPosition.clone());
       o.position.sub(eye).multiplyScalar(2.4).add(eye);
       o.scale.multiplyScalar(2.4);
       // Extend the scene's own sky image beyond the authored backdrop at extreme aspect ratios.
       const sky=[].concat(o.material).find(m=>m.map).map.clone();
       sky.mapping=THREE.EquirectangularReflectionMapping;sky.needsUpdate=true;scene.object3D.background=sky;
     }
     o.castShadow=!backdrop && o.name!=='lawn';
     o.receiveShadow=!backdrop;
     if(o.name==='caterpillar'){
       const diffuse=m=>new THREE.MeshLambertMaterial({color:m.color,map:m.map,vertexColors:m.vertexColors,side:m.side,emissive:m.color,emissiveIntensity:.045});
       o.material=Array.isArray(o.material)?o.material.map(diffuse):diffuse(o.material);
     }
     for(const mat of [].concat(o.material)){
       if(mat.isMeshStandardMaterial){mat.metalness=Math.min(mat.metalness,.12);mat.roughness=Math.max(mat.roughness,.66);if(mat.emissive.getHex()===0){mat.emissive.copy(mat.color);mat.emissiveIntensity=.055;mat.emissiveMap=mat.map}}
     }
   });
   const root=garden.getObject3D('mesh');
   addDistantHills(scene.object3D);
   setupPool(root);
   moveGarden=createGardenMotion(root);
   shadows.autoUpdate=false;
   shadows.needsUpdate=true;
   note.hidden=true;update();
 });
 garden.addEventListener('model-error',()=>note.textContent='花园模型加载失败，请重新打开预览。');
 garden.setAttribute('gltf-model','url(garden.glb?v=light1)');
}
function addDistantHills(world){
  // Two translucent ridgelines beyond the lawn move at different rates in perspective.
  for (const [depth, height, phase, tint, opacity] of [
    [-7.4, .82, 1.6, 0xb6cbb6, .43],
    [-4.9, .56, .2, 0x98ba9b, .34]
  ]) {
    const positions=[], colors=[], indices=[];
    for (let i=0;i<=100;i++) {
      const x=(i-50)*.28;
      const ridge=height+.16*Math.sin(.68*x+phase)+.09*Math.sin(1.23*x-phase);
      for (const [y,alpha] of [[-4,1],[ridge-.10,1],[ridge,0]]) {
        positions.push(x,y,depth);
        colors.push(1,1,1,alpha);
      }
      if (i===0) continue;
      const v=(i-1)*3;
      indices.push(v,v+3,v+1,v+1,v+3,v+4,v+1,v+4,v+2,v+2,v+4,v+5);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
    geometry.setIndex(indices);
    const hill=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
      color:tint,vertexColors:true,transparent:true,opacity,depthWrite:false
    }));
    hill.renderOrder=depth;
    world.add(hill);
  }
}
function setupPool(root){
 root.updateWorldMatrix(true,true);
 const water=root.getObjectByName('poolSurface'), lawn=root.getObjectByName('lawn');
 // The source A-Frame circle has unit scale in its local XY plane.
 // Retain half of the Blender enlargement along each in-plane axis.
 lawn.scale.x=1+(lawn.scale.x-1)*.5;
 lawn.scale.y=1+(lawn.scale.y-1)*.5;
 lawn.updateWorldMatrix(true,false);
 const rim=root.getObjectByName('poolBorder');
 const center=water.getWorldPosition(new THREE.Vector3());
 const rise=new THREE.Box3().setFromObject(rim).max.y-.002-center.y;
 root.traverse(o=>{
   if(o===water || o.name.startsWith('poolHighlight')){
     const point=o.getWorldPosition(new THREE.Vector3());
     point.y+=rise;
     o.position.copy(o.parent.worldToLocal(point));
     o.castShadow=false;
   }
 });
 water.updateWorldMatrix(true,false);
 water.material.opacity=.36;
 water.material.depthWrite=false;
 const radius=5.30;
 const lawnToPool=water.matrixWorld.clone().invert().multiply(lawn.matrixWorld);
 lawn.material=lawn.material.clone();
 lawn.material.onBeforeCompile=shader=>{
   shader.uniforms.lawnToPool={value:lawnToPool};
   shader.vertexShader='uniform mat4 lawnToPool; varying vec2 poolUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npoolUV=(lawnToPool*vec4(position,1.0)).xy;');
   shader.fragmentShader='varying vec2 poolUV;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>\nif(dot(poolUV,poolUV)<${radius*radius}) discard;`);
 };
 const bed=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,1,96),new THREE.MeshLambertMaterial({color:0x8bbbc3}));
 const depth=.33;
 bed.rotation.x=Math.PI/2;
 bed.scale.y=depth/new THREE.Vector3().setFromMatrixColumn(water.matrixWorld,2).length();
 bed.position.z=-bed.scale.y/2;
 // Face the cylinder inward so the visible cap is the bottom below the swimming fish.
 bed.material.side=THREE.BackSide;
 water.add(bed);
}
function init(){start().catch(e=>{note.textContent='预览未能启动，请使用启动预览.cmd';console.error(e)})}
if(scene.hasLoaded)init();else scene.addEventListener('loaded',init,{once:true});
