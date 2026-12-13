import sharp from 'sharp';
import {imageType} from './student-policy.mjs';
// Decode and re-encode, dropping EXIF/GPS, comments, profiles and trailing payloads.
export async function sanitizePhoto(bytes,declaredType){
 const actual=imageType(bytes);if(!actual||actual!==declaredType||bytes.length>2*1024*1024)throw new Error('Invalid image');
 const img=sharp(bytes,{limitInputPixels:16000000,failOn:'warning',animated:false});
 const meta=await img.metadata();if(!meta.width||!meta.height||meta.width*meta.height>16000000||(meta.pages||1)>1)throw new Error('Invalid image dimensions');
 const output=await img.rotate().resize({width:1200,height:1200,fit:'inside',withoutEnlargement:true}).webp({quality:82}).toBuffer();
 if(output.length>2*1024*1024||imageType(output)!=='image/webp')throw new Error('Invalid output');
 return output;
}
