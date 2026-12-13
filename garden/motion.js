function gardenBreathing(root) {
  // Blender exported some body parts under separate rigs. Scale each piece
  // about the same contact point so faces and accessories stay attached.
  const characters = [
    [/^marthaBody(?:\.\d+)?$/, .018, 1.1, 0],
    [/^ellaBody(?:\.\d+)?$/, .026, 1.35, 1.1],
    [/^charlotteBody(?:\.\d+)?$/, .034, 1.05, 2.4],
    [/^caterpillar$/, .019, 1.18, 3.6],
    [/^node_0\.002$/, .016, 1.04, 4.7],
  ];
  return characters.map(([pattern, amount, speed, phase]) => {
    const pieces = [];
    const bounds = new THREE.Box3();
    root.traverse(object => {
      if (!pattern.test(object.userData.name || object.name)) return;
      pieces.push(object);
      bounds.expandByObject(object);
    });
    const contact = bounds.getCenter(new THREE.Vector3());
    contact.y = bounds.min.y;
    const parts = pieces.map(object => {
      const pivot = object.parent.worldToLocal(contact.clone());
      return {object, pivot, offset: object.position.clone().sub(pivot), scale: object.scale.clone()};
    });
    return time => {
      const factor = 1 + .70 * amount * Math.sin(time * speed + phase);
      for (const {object, pivot, offset, scale} of parts) {
        object.position.copy(pivot).addScaledVector(offset, factor);
        object.scale.copy(scale).multiplyScalar(factor);
      }
    };
  });
}

function createGardenMotion(root) {
  root.updateWorldMatrix(true, true);
  const breaths = gardenBreathing(root);
  let flowerLean=0, flowerCount=0;
  const floatNames=['greencat','angel','clover','skyflowerright','skyflowerleft',
    ...['Small','Medium','Large'].map(size=>'ellaThoughtBubble'+size),
    ...[6,11,27,32,38].map(id=>'floatingPollen'+id)];
  const floats = floatNames.map((name, i) => {
    const object = root.getObjectByName(name);
    const world = object.getWorldPosition(new THREE.Vector3());
    if(name==='clover'){
      world.x-=.16;
      const stem=object.getObjectByName('cloverStem');
      stem.geometry.computeBoundingBox();
      // Anchor the leaf end while bringing the free tip closer.
      const anchor=stem.geometry.boundingBox.max.y*stem.scale.y;
      stem.translateY(anchor*.20);
      stem.scale.y*=.80;
    }
    const inverse = object.parent.matrixWorld.clone().invert();
    const point = new THREE.Vector3();
    return time => {
      const phase = i * 1.8;
      const wave = (speed) => Math.sin(time * speed + phase) - Math.sin(phase);
      point.copy(world);
      if(name==='clover' || name.startsWith('skyflower')){
        // A positive stem rotation tips the flower head to the left.
        point.x -= 1.15*flowerLean/Math.max(1,flowerCount);
        point.y += .014*wave(.64);
      }else{
        point.x += (i<5?.065:.012) * wave(.45);
        point.y += (i<5?.085:.034) * wave(.64);
      }
      object.position.copy(point.applyMatrix4(inverse));
    };
  });
  const flowers = [];
  for(const [i, suffix] of ['Left','Center','Right'].entries()){
    const plant=root.getObjectByName('leafCluster'+suffix);
    const bounds=new THREE.Box3().setFromObject(plant);
    const foot=bounds.getCenter(new THREE.Vector3());foot.y=bounds.min.y;
    plant.parent.worldToLocal(foot);
    const offset=plant.position.clone().sub(foot), initial=plant.quaternion.clone();
    const axis=new THREE.Vector3(0,0,1).applyQuaternion(plant.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    const wind=new THREE.Quaternion();
    flowers.push(time=>{
      wind.setFromAxisAngle(axis,.046*Math.sin(time*.78+i*.48));
      plant.position.copy(offset).applyQuaternion(wind).add(foot);
      plant.quaternion.copy(initial).premultiply(wind);
    });
  }
  root.traverse(object => {
    if (!/^gardenFlower\d+(?:[._]?\d+)?$/i.test(object.name)) return;
    const stem = object.children.find(child => /stem/i.test(child.name));
    if (!stem) return;
    const pivot = new THREE.Vector3(stem.position.x, 0, stem.position.z);
    const original = object.quaternion.clone();
    const start = object.position.clone();
    const scaledPivot = pivot.multiply(object.scale);
    const fixedPivot = scaledPivot.clone().applyQuaternion(original).add(start);
    const phase = object.position.x * .24 + object.position.z * .17;
    flowerCount++;
    flowers.push(time => {
      object.quaternion.copy(original);
      const lean=.083 * Math.sin(1.05*time + phase) + .019 * Math.sin(1.55*time + phase);
      flowerLean+=lean;
      object.rotateZ(lean);
      object.position.copy(scaledPivot).applyQuaternion(object.quaternion).negate().add(fixedPivot);
    });
  });
  const fish = root.getObjectByName('fish');
  const fishStart = fish.getWorldPosition(new THREE.Vector3());
  const inverse = fish.parent.matrixWorld.clone().invert();
  const fishRotation = fish.quaternion.clone();
  const facing = new THREE.Vector3(1,0,0).applyQuaternion(fish.getWorldQuaternion(new THREE.Quaternion()));
  const restHeading = Math.atan2(facing.x,facing.z);
  const pool = root.getObjectByName('poolSurface').getWorldPosition(new THREE.Vector3());
  const swimClock = {value:0};
  const shadeFish = fish.material.onBeforeCompile;
  fish.material.onBeforeCompile = function(shader,renderer){
    shadeFish.call(this,shader,renderer);
    shader.uniforms.swimTime=swimClock;
    shader.vertexShader='uniform float swimTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float tailWeight = 1.0 - smoothstep(-0.54,0.23,position.x);
      transformed.y += 0.023 * tailWeight * tailWeight * sin(swimTime * 4.3 + position.x * 6.0);`);
  };
  fish.material.needsUpdate=true;
  const up = new THREE.Vector3(0,1,0).applyQuaternion(fish.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  const turn = new THREE.Quaternion();
  let time = 0;
  return dt => {
    time += dt;
    breaths.forEach(breathe => breathe(time));
    flowerLean=0;
    flowers.forEach(sway => sway(time));
    floats.forEach(move => move(time));
    swimClock.value=time;
    const a = time * .29;
    fish.position.copy(fishStart);
    fish.position.x = pool.x + .53 * Math.sin(a);
    fish.position.z = pool.z + .23 * Math.cos(a);
    fish.position.y += .008 * Math.sin(2*a);
    fish.position.applyMatrix4(inverse);
    const heading=Math.atan2(.53*Math.cos(a),-.23*Math.sin(a));
    fish.quaternion.copy(turn.setFromAxisAngle(up, heading-restHeading+.043*Math.sin(time*4.3))).multiply(fishRotation);
  };
}

