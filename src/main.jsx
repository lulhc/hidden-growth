import React, { Suspense, useEffect, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bounds, Center, Environment, useGLTF } from "@react-three/drei";
import { gsap } from "gsap";
import * as THREE from "three";
import modelUrl from "../hero/hidden-growth-model.glb?url";

window.THREE = THREE;
import("../script.js");

function SoftParticles() {
  const points = useRef();
  const particles = useMemo(() => {
    const positions = [];
    for (let index = 0; index < 72; index += 1) {
      positions.push(
        (Math.random() - 0.5) * 8.4,
        (Math.random() - 0.42) * 4.6,
        -2.8 - Math.random() * 2.8,
      );
    }
    return new Float32Array(positions);
  }, []);

  useFrame(({ clock }) => {
    if (!points.current) return;
    points.current.rotation.y = Math.sin(clock.elapsedTime * 0.08) * 0.08;
    points.current.position.y = Math.sin(clock.elapsedTime * 0.18) * 0.05;
  });

  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={particles.length / 3} array={particles} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial
        color="#dfe8dc"
        size={0.018}
        transparent
        opacity={0.34}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

const MODEL_FRONT_ROTATION_Y = -Math.PI / 2;

function FashionModel() {
  const group = useRef();
  const { scene } = useGLTF(modelUrl);
  const { pointer } = useThree();

  useEffect(() => {
    const materials = new Set();
    scene.traverse((object) => {
      if (!object.isMesh) return;
      object.castShadow = true;
      object.receiveShadow = true;
      const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
      objectMaterials.forEach((material) => {
        if (!material) return;
        materials.add(material);
        material.transparent = true;
        material.opacity = 0;
        material.needsUpdate = true;
      });
    });

    if (group.current) {
      gsap.fromTo(
        group.current.position,
        { z: -7, y: -0.16 },
        { z: 0, y: 0, duration: 3.2, ease: "power3.out" },
      );
      gsap.fromTo(group.current.scale, { x: 0.82, y: 0.82, z: 0.82 }, { x: 1, y: 1, z: 1, duration: 3.2, ease: "power3.out" });
    }

    const tweens = Array.from(materials).map((material) =>
      gsap.to(material, { opacity: 1, duration: 2.6, ease: "power2.out", delay: 0.28 }),
    );

    return () => tweens.forEach((tween) => tween.kill());
  }, [scene]);

  useFrame((_, delta) => {
    if (!group.current) return;
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, MODEL_FRONT_ROTATION_Y + pointer.x * 0.28, 4.2, delta);
    group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, -pointer.y * 0.14, 4.2, delta);
  });

  return (
    <group ref={group}>
      <Bounds fit clip observe margin={1.18}>
        <Center>
          <primitive object={scene} />
        </Center>
      </Bounds>
    </group>
  );
}

function HeroModelScene() {
  return (
    <Canvas
      camera={{ position: [0, 0, 6.4], fov: 35 }}
      gl={{ antialias: true, alpha: true }}
      dpr={[1, 1.7]}
      shadows
    >
      <ambientLight intensity={0.82} />
      <directionalLight position={[2.8, 3.8, 4.5]} intensity={1.35} />
      <spotLight position={[-3, 2, 3.6]} angle={0.42} penumbra={0.72} intensity={1.1} color="#d5ddcf" />
      <SoftParticles />
      <Suspense fallback={null}>
        <FashionModel />
        <Environment preset="night" />
      </Suspense>
    </Canvas>
  );
}

const heroRoot = document.getElementById("hero-model-root");
if (heroRoot) {
  createRoot(heroRoot).render(<HeroModelScene />);
}

useGLTF.preload(modelUrl);

