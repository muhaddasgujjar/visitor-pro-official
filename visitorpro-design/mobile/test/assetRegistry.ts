/** Metro supplies the asset registry when bundling; Jest's web project needs a stand-in (icons use no assets). */
export const getAssetByID = () => undefined;
export const registerAsset = () => 0;
