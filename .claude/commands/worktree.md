---
description: Crea un git worktree aislado en .trees/<nombre> y ejecuta ahí el requerimiento
argument-hint: <requerimiento a implementar>
---

Requerimiento del usuario: $ARGUMENTS

Sigue estos pasos:

1. Deduce un nombre corto en kebab-case (2 a 4 palabras, sin espacios ni acentos) que describa el requerimiento. Ejemplo: `add-sound-effects`.
2. Verifica que `.trees/` esté en `.gitignore`. Si no está, agrégalo.
3. Crea el worktree y una rama nueva con el mismo nombre, partiendo de la rama actual:
   `git worktree add .trees/<nombre> -b <nombre>`
   Si la rama o la carpeta ya existen, elige otro nombre; no sobrescribas nada.
4. Trabaja únicamente dentro de `.trees/<nombre>`. Usa rutas absolutas hacia esa carpeta en todas las lecturas, ediciones y comandos. No modifiques archivos del directorio principal.
5. Ejecuta el requerimiento de forma independiente en ese worktree, respetando las reglas del `CLAUDE.md` del proyecto.
6. Al terminar, informa: nombre del worktree, ruta, rama y resumen de los cambios. No hagas commit, push ni elimines el worktree salvo que el usuario lo pida. Indica cómo limpiarlo: `git worktree remove .trees/<nombre>`.
