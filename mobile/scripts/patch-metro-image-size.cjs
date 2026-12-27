const fs = require('node:fs');
const path = require('node:path');

const metroPackage = require.resolve('metro/package.json');
const assetsPath = path.join(path.dirname(metroPackage), 'src', 'Assets.js');
const source = fs.readFileSync(assetsPath, 'utf8');
const legacyImport = 'const getImageSize = require("image-size");';
const compatibleImport = 'const getImageSize = require("image-size").imageSize;';
const legacyCall = 'const dimensions = isImage ? getImageSize(isImageInput) : null;';
const compatibleCall = 'const dimensions = isImage ? getImageSize(typeof isImageInput === "string" ? fs.readFileSync(isImageInput) : isImageInput) : null;';

let patchedSource = source;
if (patchedSource.includes(legacyImport)) patchedSource = patchedSource.replace(legacyImport, compatibleImport);
else if (!patchedSource.includes(compatibleImport)) {
  throw new Error('Unexpected Metro Assets.js image-size import; review the Expo/Metro upgrade before building.');
}
if (patchedSource.includes(legacyCall)) patchedSource = patchedSource.replace(legacyCall, compatibleCall);
else if (!patchedSource.includes(compatibleCall)) {
  throw new Error('Unexpected Metro Assets.js image-size invocation; review the Expo/Metro upgrade before building.');
}

if (patchedSource !== source) fs.writeFileSync(assetsPath, patchedSource);
