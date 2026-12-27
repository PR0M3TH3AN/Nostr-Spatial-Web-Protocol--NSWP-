// Section through a wall. The room is to the right of the section.
export function shapeGuide(g:CanvasRenderingContext2D,x:number,y:number,w:number){
  g.save();g.translate(x,y);g.scale(w/300,w/300);
  for(const [i,name] of ["In","Through","Out"].entries()){
    g.fillStyle="#192425";g.fillRect(3,0,94,88);
    g.fillStyle="#ccb898";
    g.fillRect(31,8,27,14);g.fillRect(31,44,27,14);
    if(i!==1)g.fillRect(31,22,i===2?27:10,22);
    g.fillStyle=i===2?"#54ffcb":"#ffb455";
    g.fillRect(i===2?58:i===1?31:41,22,i===2?22:i===1?27:17,22);
    g.fillStyle="#fff";g.font="600 13px system-ui";g.textAlign="center";g.textBaseline="middle";
    g.fillText(name,50,73);g.translate(100,0);
  }
  g.restore();
}

export function outlinePicture(mode:"Rectangle"|"Outline"){
  let canvas:HTMLCanvasElement;
  return ()=>{
    if(canvas)return canvas;
    canvas=document.createElement("canvas");canvas.width=canvas.height=80;
    const g=canvas.getContext("2d")!;
    g.fillStyle="#16282c";g.fillRect(0,0,80,80);
    g.strokeStyle="#30494a";
    for(let n=8;n<80;n+=16){g.beginPath();g.moveTo(n,0);g.lineTo(n,80);g.moveTo(0,n);g.lineTo(80,n);g.stroke();}
    const points=mode==="Rectangle"?[[8,24],[72,24],[72,56],[8,56]]:[[8,8],[40,8],[40,40],[72,40],[72,72],[8,72]];
    g.beginPath();for(const [x,y] of points)g.lineTo(x,y);g.closePath();
    g.fillStyle="#2e685e";g.fill();g.strokeStyle="#74f3c2";g.lineWidth=2;g.stroke();
    g.fillStyle="#ffe0ab";for(const [x,y] of points)g.fillRect(x-3,y-3,6,6);
    return canvas;
  };
}
