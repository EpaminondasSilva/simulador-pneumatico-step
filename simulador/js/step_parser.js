/**
 * Parser nativo de arquivos CAD STEP (ISO-10303-21) em JavaScript puro (100% offline).
 * Extrai metadados, árvore de peças (PRODUCT), contagens B-Rep, bounding box (mm)
 * e nuvem amostrada de vértices 3D (CARTESIAN_POINT) para visualização interativa.
 */

function cleanStepString(str) {
  if (!str) return '';
  return str
    .replace(/Ã[\u0098\u02dc]/g, 'Ø')
    .replace(/Ã©/g, 'é')
    .replace(/Ã¡/g, 'á')
    .replace(/Ã£/g, 'ã')
    .replace(/Ã§/g, 'ç')
    .trim();
}

export function parseStepText(text, fileName = 'modelo.step', fileSizeBytes = 0) {
  const isStep = /ISO-10303-21/i.test(text.slice(0, 500));
  if (!isStep) {
    throw new Error('Arquivo não possui cabeçalho padrão STEP (ISO-10303-21).');
  }

  // Extrai cabeçalho FILE_NAME e FILE_SCHEMA
  const headerMatch = text.match(/HEADER;([\s\S]*?)ENDSEC;/i);
  const headerText = headerMatch ? headerMatch[1] : '';

  const schemaMatch = headerText.match(/FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i);
  const fileNameMatch = headerText.match(
    /FILE_NAME\s*\(\s*'([^']*)'\s*,\s*'([^']*)'[\s\S]*?'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*\)/i
  );

  // Extrai todos os PRODUCT(...) da montagem
  const productRegex = /PRODUCT\s*\(\s*'([^']*)'\s*,\s*'([^']*)'/g;
  const parts = [];
  const seen = new Set();
  let match;
  while ((match = productRegex.exec(text)) !== null) {
    const pName = cleanStepString(match[1] || match[2]);
    if (pName && !seen.has(pName)) {
      seen.add(pName);
      parts.push(pName);
    }
  }

  const solidCount = (text.match(/MANIFOLD_SOLID_BREP\s*\(/g) || []).length;
  const faceCount = (text.match(/ADVANCED_FACE\s*\(/g) || []).length;
  const cylSurfaceCount = (text.match(/CYLINDRICAL_SURFACE\s*\(/g) || []).length;

  // Extrai CARTESIAN_POINTs para bounding box e amostragem 3D
  const ptRegex = /CARTESIAN_POINT\s*\(\s*'[^']*'\s*,\s*\(\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s*,\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s*,\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s*\)\s*\)/g;

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  let totalPoints = 0;

  const rawPoints = [];
  while ((match = ptRegex.exec(text)) !== null) {
    const x = parseFloat(match[1]);
    const y = parseFloat(match[2]);
    const z = parseFloat(match[3]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    // Ignora pontos absurdamente grandes (planos infinitos auxiliares)
    if (Math.abs(x) > 1e5 || Math.abs(y) > 1e5 || Math.abs(z) > 1e5) continue;

    totalPoints++;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;

    rawPoints.push([x, y, z]);
  }

  // Amostragem uniforme de até 1600 pontos para manter 60 FPS no Canvas 3D
  const maxSamples = 1600;
  const sampledPoints = [];
  if (rawPoints.length > 0) {
    const stride = Math.max(1, Math.floor(rawPoints.length / maxSamples));
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    for (let i = 0; i < rawPoints.length; i += stride) {
      const [x, y, z] = rawPoints[i];
      sampledPoints.push([x - cx, y - cy, z - cz]);
    }
  }

  const sizeX = Number.isFinite(minX) ? maxX - minX : 0;
  const sizeY = Number.isFinite(minY) ? maxY - minY : 0;
  const sizeZ = Number.isFinite(minZ) ? maxZ - minZ : 0;

  return {
    fileName,
    fileSizeBytes: fileSizeBytes || text.length,
    schema: schemaMatch ? schemaMatch[1] : 'ISO-10303-21',
    timestamp: fileNameMatch ? fileNameMatch[2] : '',
    cadKernel: fileNameMatch ? fileNameMatch[4] : 'STEP CAD',
    rootAssembly: parts[0] || fileName.replace(/\.(step|stp)$/i, ''),
    parts: parts.length > 1 ? parts.slice(1) : parts,
    allProducts: parts,
    stats: {
      solids: solidCount,
      faces: faceCount,
      cylindricalSurfaces: cylSurfaceCount,
      cartesianPoints: totalPoints,
    },
    bbox: {
      sizeX: Number(sizeX.toFixed(1)),
      sizeY: Number(sizeY.toFixed(1)),
      sizeZ: Number(sizeZ.toFixed(1)),
    },
    sampledPoints,
  };
}
