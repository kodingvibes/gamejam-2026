# Capa de render: IBL, sombras, ACES y bloom

Todo frame sale por una capa de render (`src/world/Environment.ts`) que hace cuatro cosas juntas: environment IBL desde un HDRI CC0 (`neon_photostudio`, Poly Haven), sombra de la luz clave, tone mapping ACES y bloom sobre los emisivos. Sorprende porque el juego ya se veia neon sin nada de eso, pero un casco con metalness 0.9 y sin entorno se ve negro o plano: el IBL es lo que convierte el metal en metal. El fondo de la escena sigue siendo el color plano de la **Arena** — el HDRI ilumina y se refleja, no se ve como cielo.

## Considered Options

- **Solo modelos, con la iluminacion plana anterior.** Descartado por decision del usuario: sin IBL el PBR casi no se nota.
- **Cielo con el HDRI de fondo.** Descartado: un estudio fotografico de fondo rompe la lectura de interior neon y tapa los **Pilares**.
- **IBL + sombras + ACES + bloom, con fondo plano.** Elegido: el material y la luz hacen el realismo y la **Arena** conserva su identidad.

## Consequences

- El bloom se calibro midiendo: con threshold 0.45 florecen los emisivos y el piso queda afuera (su maximo lineal medido es 0.21). Con 0.75 los magenta no florecian; con 0.25 el piso se lavaba.
- La camara de sombra se ajusta a la huella real de la **Arena** importando `ARENA`, no con numeros a mano, y el barrido que marca quien proyecta sombra corre cada 30 frames para no recorrer la escena cada frame.
- Sin GPU (SwiftShader o llvmpipe: headless, CI, maquinas viejas) la capa se apaga sola: dibujo directo, sin bloom ni sombras y con pixel ratio 1. Con el composer el juego caia a menos de 10 fps y el **Gate** medía lentitud, no logica. El costo de esa decision es que el gate no ejercita el camino con post-proceso.
- El **Gate** corre con dos workers: cada uno levanta su propio contexto WebGL y cinco a la vez ahogan el render por software.
