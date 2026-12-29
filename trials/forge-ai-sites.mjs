// The host owns the starting drawings. No builder receives this function or a recipe.
export function orderDrawing(key){
  const blocks=[],marks=[];
  const strut=(x,z,w,d,y,h,tint)=>blocks.push({type:"floor",x,z,w,d,y,h,tint,thickness:200,finish:"gray"});
  if(key==="cabin"){
    strut(-6500,-4000,10000,11000,4000,450,0xa38053);
    for(const x of [-6500,3350])strut(x,-4000,150,11000,4450,670,0x604231);
    strut(-1700,5900,400,400,4450,6700,0x795739);
    strut(-4400,5900,5800,380,9650,230,0x795739);
  }
  if(key==="hut")marks.push({kind:"river",natural:true,radius:1600,depth:750,
    points:[[-5000,-15000,4100],[-5000,0,4060],[-5000,15000,4020]]});
  if(key==="friendly")blocks.push({type:"room",x:-1000,z:-4500,w:6000,d:6000,y:4080,h:3000,
    thickness:200,finish:"gray",tint:0x828789,door:"+Z",roof:true,roofStyle:"flat"});
  return {seed:1,terrain:{heightMm:key==="chapel"?3000:0},edits:[],
    studio:{blocks,marks,lights:[],plants:[],sky:0x89aabc,fill:150,sun:190,azimuth:45,elevation:50,surface:"natural"}};
}
