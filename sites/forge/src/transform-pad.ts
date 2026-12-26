import type {UiAction} from "nswp-sdk/ui";

type Axis="x"|"y"|"z";
type Edit=void|Promise<void>;
type Actions={
  move?:(axis:Axis,mm:number)=>Edit;
  rotate?:(degrees:number)=>Edit;
  scale?:(factor:number)=>Edit;
  allow?:(op:Axis|"rotate"|"scale")=>boolean;
};
// Share the wrist and desktop action model. Constrained items provide only
// valid axes. Each tap goes through one normal validated editor transaction.
export function transformPad(add:(a:UiAction)=>void,prefix:string,hidden:()=>boolean,
  changed:()=>void,actions:Actions){
  let fine=false;
  const units=()=>[actions.move?(fine?"5 cm":"50 cm"):"",actions.rotate?(fine?"1°":"15°"):"",actions.scale?(fine?"1%":"10%"):""].filter(Boolean).join(" / ");
  const mm=()=>fine?50:500;
  const turn=()=>fine?1:15;
  const percent=()=>fine?1:10;
  const id="fg-"+prefix+"-pad-";
  add({id:id+"precision",hidden,label:()=>(fine?"Fine":"Step")+" · "+units(),
    act(){fine=!fine;changed();},on:()=>fine});
  for(const op of ["x","y","z","rotate","scale"] as const){
    const axis=op!=="rotate"&&op!=="scale";
    if(!(axis?actions.move:actions[op]))continue;
    for(const d of [-1,1]){
      const sign=d<0?" −":" +";
      add({id:id+op+(d<0?"-minus":"-plus"),
        hidden:()=>hidden()||actions.allow?.(op)===false,
        label:()=>axis?op.toUpperCase()+sign+mm()/10+" cm":op==="rotate"?"Turn"+sign+turn()+"°":"Size"+sign+percent()+"%",
        act:()=>axis?actions.move!(op,d*mm()):op==="rotate"?actions.rotate!(d*turn()):actions.scale!(1+d*percent()/100)});
    }
  }
}
