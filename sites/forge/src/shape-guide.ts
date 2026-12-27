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
