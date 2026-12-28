# Impacto de proyectiles por barrido

Cada proyectil se barre con `world.castShape`: una bola de 0.16 metros viaja de la posición del frame anterior a la nueva y se acepta el primer impacto contra un **Chaser**, con radio de impacto del tamaño de su silueta visible (0.6 metros). Sorprende porque el camino obvio —preguntar, frame a frame, si el proyectil intersecta algo— fallaba de dos maneras a la vez: solo contaba si el centro del proyectil entraba en el collider enemigo, y a 30 m/s un frame lento de 50 ms lo desplaza 1.5 metros, más que el diámetro del objetivo.

## Considered Options

- **Intersecciones por frame contra el collider.** Descartado: es lo que producía la sensación de "hay que darle al centro" y dejaba pasar tiros en frames lentos.
- **Radios más grandes sin barrido.** Descartado: perdona en pantalla pero el proyectil sigue atravesando objetivos cuando la tasa de frames cae.
- **Barrido con radios visibles.** Elegido: cuenta cualquier punto del proyectil contra cualquier punto del **Chaser**, a cualquier tasa de frames.

## Consequences

- El barrido debe filtrar por **Chaser**: sin filtro la consulta encuentra el propio collider del proyectil —o el de otro proyectil— y el disparo muere al nacer. Ese bug existió y lo cazó el gate.
- La consulta convive con [ADR 0002](./0002-glb-y-rapier.md): los cuerpos siguen siendo kinematic y sensores, y el barrido no depende de los pares de contacto.
- El gate dispara al borde de la silueta y exige que el **Chaser** muera, no que el disparo lo roce.
