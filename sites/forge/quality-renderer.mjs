// Keep Three's one traversal, shadow pass, eye masks, clipping and transparent
// ordering. The adapter is applied in memory to the pinned build only.
import {readFileSync} from "node:fs";
export function adaptRenderer(source){
  const call="if ( opaqueObjects.length > 0 ) renderObjects( opaqueObjects, scene, camera );";
  if(source.split(call).length!==2)throw Error("Review the Forge opaque pass for this version of Three");
  const insert=(at,after)=>{
    if(source.split(at).length!==2)throw Error("Review Three instrumentation for "+at);
    source=source.replace(at,at+after);
  };
  insert("function WebGLAttributes( gl ) {"," const meter=arguments[1];");
  insert("new WebGLAttributes( _gl );",""); // assert one renderer-owned attribute store
  source=source.replace("new WebGLAttributes( _gl );","new WebGLAttributes( _gl, _this );");
  insert("gl.bufferData( bufferType, array, usage );"," if(meter.forgeMeter)meter.forgeMeter.upload+=array.byteLength;");
  insert("gl.bufferSubData( bufferType, 0, array );"," if(meter.forgeMeter)meter.forgeMeter.upload+=array.byteLength;");
  insert("array, range.start, range.count );"," if(meter.forgeMeter)meter.forgeMeter.upload+=array.BYTES_PER_ELEMENT*range.count;");
  const shadow="renderObject( scene, camera, shadowCamera, light, layers, this.type );";
  if(source.split(shadow).length!==2)throw Error("Review shadow timing for this Three build");
  source=source.replace(shadow,`const forgeDepth=shadowCamera.userData.forgeDepth;
    const startedDepth=typeof forgeDepth==="function"?performance.now():0;
    ${shadow}
    if(typeof forgeDepth==="function")forgeDepth(performance.now()-startedDepth);`);
  const draw="renderObject( object, scene, camera, geometry, material, group );";
  const at=source.lastIndexOf(draw);
  if(at<source.indexOf("function renderObjects("))throw Error("Review Forge draw accounting");
  source=source.slice(0,at)+`const meter=_this.forgeMeter;
    const before=meter&&info.render.triangles;
    ${draw}
    if(meter)meter.draw(object,camera,info.render.triangles-before);`+source.slice(at+draw.length);
  return source.replace(call,`if ( opaqueObjects.length > 0 && ! _this.forgeOpaque?.(
    scene, camera, viewport, opaqueObjects,
    list => renderObjects( list, scene, camera ),
    () => textures.updateMultisampleRenderTarget( _currentRenderTarget ),
    () => { if ( viewport ) state.viewport( _currentViewport.copy( viewport ) ); }
  ) ) renderObjects( opaqueObjects, scene, camera );`);
}
export const qualityRenderer={name:"forge-opaque-pass",setup(build){
  build.onLoad({filter:/[/\\]three[/\\]build[/\\]three\.module\.js$/},({path})=>({
    contents:adaptRenderer(readFileSync(path,"utf8")),loader:"js"
  }));
}};
