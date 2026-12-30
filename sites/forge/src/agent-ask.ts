import type { Forge } from "./forge.js";
import { Landing, CHANGED } from "./landing.js";
import type { Recipe } from "./voxel/recipe.js";
import type { Answer, Step } from "./workshop.js";
import { Installed } from "./agent-installed.js";
import { outline } from "./agent-outline.js";
import { allowed, atHeight, sharedSettings, campSteps, ideas, prepare, scratch, words, type Point, type Proposal } from "./agent-plan.js";

export type Phase="idle"|"checking"|"review"|"change"|"building"|"done"|"problem"|"removing";
const moved="The world changed. Check this spot again.";
const busy="Finish the stroke and let it save first.";
const stopped="Stopped. Nothing was placed.";
const own={name:"Builder",kind:"agent"} as const;
const wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));

/** Commands run on a private copy. The only way into page.take is a local
 * decision on the exact proposal currently on display. */
export class LocalPlans {
  private page;
  private plan?:Proposal;
  private placed?:Recipe;
  private drawing?:ReturnType<typeof outline>;
  private active?:NonNullable<Forge["landing"]>;
  private token=0;
  private cancelled=false;
  private count=0;
  private session=-1;
  private stage?:Proposal["stages"][number];
  private installed=new Installed();
  get revision(){return this.token;}
  private before?:string|null;
  private idea=0;
  private center:Point={x:0,z:0};
  private offset=0;
  phase:Phase="idle";
  line="";
  constructor(private f:Forge,private refresh:()=>void=()=>{},private pause=wait){
    this.page=f.workshopPage();
    f.localPlan={
      copy:s=>this.installed.copy(s),
      play:on=>this.drawing?.show(!on&&this.session===f.gameSession),
      shown:(r,other,by,touched,input)=>{
        if(other){this.reset();return;}
        if(this.session!==f.gameSession)return;
        if(this.phase==="done"&&f.root===this.before){this.reset();return;}
        const joined=this.active?.plan;
        if(by===own && this.phase==="building" && this.stage && joined && !joined.installed && r.studio){
          joined.installed=r;
          this.installed.placed(r.studio,this.stage.slots);
        }else if(this.placed||joined?.installed)this.installed.follow(r.studio,touched,input);
      }
    };
  }
  private show(phase:Phase,line:string){
    this.phase=phase;this.line=line;this.refresh();
  }
  private safe() {
    const f=this.f;
    if(f.unwritten||f.unfinished||f.unkept||!f.ready||!f.root||f.fx.stroke)throw Error(busy);
    if(f.builder||f.landing && f.landing!==this.active)throw Error("Finish the other job first.");
    if(f.playing||f.published||f.placing||f.bench?.active||f.recipe().district)throw Error("Return to the local world editor first.");
    const why=this.page.busy();
    if(why)throw Error(why);
  }
  private clear(){
    this.drawing?.dispose();this.drawing=undefined;
  }
  private reset(message=""){
    this.token++;this.cancelled=true;this.active?.halt(true);this.active?.end();
    this.clear();this.placed=undefined;this.plan=undefined;this.count=0;
    this.installed.clear();this.stage=undefined;this.session=-1;this.offset=0;
    this.show("idle",message);
  }
  private check(token:number){
    if(token!==this.token||this.cancelled||this.session!==this.f.gameSession)throw Error(stopped);
    this.safe();
  }
  private async draft(steps:Step[],token:number){
    this.check(token);
    const base=this.f.recipe();
    const worker=this.active=new Landing(this.f.landingSite());
    try{
      const sheet=await scratch(this.page,base,s=>{
        this.check(token);
        if(base!==this.f.recipe())throw Error(moved);
        return worker.check(s);
      },Array.isArray(steps)&&steps.some(step=>typeof step?.asset==="string"&&step.asset.startsWith("store:")));
      const plan=await prepare(this.page,base,steps,sheet);
      this.check(token);
      if(base!==this.f.recipe())throw Error(moved);
      return plan;
    }finally{worker.end();if(this.active===worker)this.active=undefined;}
  }
  async run(command:string,input:Record<string,unknown>={}):Promise<Answer>{
    try{
      if(command==="look"||command==="search"||command==="ground"){
        const sheet=await scratch(this.page,this.f.recipe(),()=>undefined,command==="search"&&(!input?.category||input.category==="library"));
        const reply=await sheet.run(command,input);
        if(command==="search"&&reply.ok){
          for(const item of reply.results as {asset:string;canPlan?:boolean;takes:string[]}[]){
            item.canPlan=allowed.test(item.asset);
            if(item.canPlan)item.takes=item.takes.filter(k=>!sharedSettings.includes(k)&&(k!=="y"||atHeight(item.asset)));
          }
        }
        return reply;
      }
      if(command!=="check"&&command!=="propose")throw Error("Use search, look, ground, check or propose.");
      if(this.active||this.placed||!["idle","change","problem"].includes(this.phase))throw Error("Finish this plan first.");
      this.safe();
      if(!input||Object.keys(input).some(k=>k!=="steps"))throw Error("Give only steps. The person decides whether to build.");
      if(!Array.isArray(input.steps)||input.steps.length>32)throw Error("Choose 1 to 32 pieces. Split larger plans.");
      const steps=structuredClone(input.steps) as Step[];
      const token=++this.token, prior=this.phase, line=this.line;
      this.cancelled=false;
      this.session=this.f.gameSession;
      this.show("checking","Checking the ground and the pieces…");
      try {
        const plan=await this.draft(steps,token);
        this.check(token);
        if(command==="propose"){
          this.clear();this.plan=plan;this.center={x:plan.site.x,z:plan.site.z};
          this.drawing=outline(this.f.group,plan.boxes);
          this.show("review",plan.line);
        }else this.show(prior,line);
        return {ok:true,summary:plan.line,budget:plan.budget,site:plan.site,approval:command==="propose"};
      }catch(e){
        if(token!==this.token)return {ok:false,error:stopped,nothingChanged:true};
        this.show(prior,line);
        throw e;
      }
    }catch(e){return {ok:false,error:words(e),nothingChanged:true};}
  }
  async ask(center:Point,idea=0){
    if(!["idle","problem","change"].includes(this.phase))return;
    this.center=center;this.idea=idea;
    await this.offer(campSteps(center,idea));
  }
  private async offer(steps:Step[]){
    const session=this.f.gameSession;
    const reply=await this.run("propose",{steps});
    if(session!==this.f.gameSession)return;
    if(!reply.ok&&this.phase!=="idle"&&this.phase!=="change"&&this.phase!=="problem")return;
    if(!reply.ok && reply.error!==stopped){
      if(this.plan&&this.drawing){this.show("change",String(reply.error));return;}
      this.clear();this.show("problem",String(reply.error));
    }
  }
  change(){if(this.phase==="review")this.show("change","Try another design here or move this one.");}
  vary(){return this.ask(this.center,(this.idea+1)%ideas.length);}
  move(){
    if(this.phase!=="change"&&this.phase!=="problem")return;
    const [x,z]=[[5,0],[-5,-4],[-5,4],[5,0]][this.offset++%4];
    return this.retry({x:this.center.x+x,z:this.center.z+z});
  }
  retry(center:Point){
    if(this.phase!=="change"&&this.phase!=="problem")return;
    if(!this.plan)return this.ask(center,this.idea);
    const steps=structuredClone(this.plan.steps);
    const dx=center.x-this.plan.site.x,dz=center.z-this.plan.site.z;
    for(const step of steps){
      const set=step.set!;
      set.x=Number(set.x)+dx;set.z=Number(set.z)+dz;
    }
    return this.offer(steps);
  }
  stop(){
    if(this.phase==="building"){
      this.cancelled=true;
      this.active?.halt(true);
      this.active?.end();
      this.show("building","Stopping…");
    }else if(this.phase!=="removing"){
      this.reset();
    }
  }
  private async install(plan:Proposal,token:number){
    const f=this.f, landing=this.active=new Landing(f.landingSite());
    try {
      let source=plan.base;
      for(const step of plan.stages){
        this.check(token);
        f.landing=landing;
        const valid=()=>{
          this.check(token);
          if(f.recipe()!==source||f.landing!==landing||this.placed&&!f.canUndoLayout(this.placed))throw Error(moved);
          if(plan.boxes.some(b=>f.standing&&Math.hypot(f.standing.x-b.x,f.standing.z-b.z)<1+Math.max(b.w,b.d)/2))
            throw Error("Step away from the outlines first.");
        };
        valid();
        this.stage=step;
        const joined:{previous?:Recipe;installed?:Recipe}=landing.plan={previous:this.placed};
        const why=await this.page.take(step.layout,own,()=>{try{valid();}catch(e){return words(e);}});
        if(f.landing===landing)f.landing=undefined;
        if(why)throw Error(why===CHANGED?moved:why);
        if(token!==this.token||this.session!==f.gameSession)return;
        // The ordinary layout fallback (water or traced geometry) is one stage.
        if(!joined.installed||joined.installed===source)throw Error(moved);
        source=joined.installed;
        this.placed=source;this.count=step.count;
        this.drawing?.through(step.count);
        if(f.recipe()!==source||this.cancelled||!this.page.kept())break;
        if(step.count<plan.steps.length){
          this.show("building",step.count+" of "+plan.steps.length+" pieces placed.");
          await this.pause(320);
        }
      }
    }finally{
      await landing.drained();
      if(f.landing===landing)f.landing=undefined;
      if(token===this.token){
        this.stage=undefined;
        if(landing.plan?.interrupted)this.cancelled=true;
      }
      landing.end();
      if(this.active===landing)this.active=undefined;
    }
  }
  async build(){
    if(this.phase!=="review"||!this.plan||this.session!==this.f.gameSession)return;
    const token=this.token;
    let note="";
    this.before=this.f.root;
    this.show("building","Building in stages…");
    try{
      this.check(token);
      if(this.plan.base!==this.f.recipe()){
        note="Rechecked the area. ";
        this.show("building","The world changed. Rechecking this spot…");
        const next=await this.draft(this.plan.steps,token);
        this.check(token);
        const movedGround=this.plan.stamp!==next.stamp;
        this.plan=next;
        if(movedGround){
          this.token++; // The old approval cannot accept a different drawing.
          this.clear();this.drawing=outline(this.f.group,next.boxes);
          this.show("review","Ground changed. Check the new outlines. "+next.line);
          return;
        }
      }
      await this.install(this.plan,token);
    }catch(e){note+=this.cancelled?"":words(e)+" ";}
    if(token!==this.token)return;
    this.clear();
    if(!this.placed){
      // Keep the design for Move and Check here. A retry must be reviewed again.
      this.show("problem",this.cancelled?stopped:note);
    }else{
      if(this.f.root===this.before){this.reset();return;}
      const status=this.count===this.plan.steps.length?"Built. ":"Stopped after "+this.count+" pieces. ";
      this.plan=undefined; // No uninstalled stages survive in the removal record.
      this.show("done",note+status+(this.page.kept()?"":"Save this world before leaving."));
    }
  }
  async takeBack(){
    if(this.phase!=="done"||!this.placed||this.session!==this.f.gameSession)return;
    const token=this.token, page=this.page, f=this.f, base=f.recipe();
    this.show("removing","Taking back the plan…");
    try{
      this.cancelled=false;
      this.check(token);
      const free=()=>{if(f.held().length||f.fx.selected>=0)throw Error("Put down the selected piece first.");};
      free();
      let skipped=0;
      if(f.canUndoLayout(this.placed)){
        await f.undoBuilt();
        if(f.recipe()===base)throw Error("Finish editing and try again.");
      }else{
        // Use only the continuously owned pieces, with names from the current
        // layout. A private workshop still checks attachments and remaps copies.
        const pieces=this.installed.remaining(base.studio);
        skipped=this.count-pieces.length;
        if(pieces.length){
          const sheet=await scratch(page,base,()=>undefined);
          this.check(token);
          const steps=pieces.map(piece=>({do:"remove",piece:sheet.name(piece)}));
          const result=await sheet.run("build",{job:"remove-plan",id:"remove",steps});
          if(!result.ok)throw Error(result.error);
          const guard=()=>{
            this.check(token);
            free();
            if(f.recipe()!==base)throw Error(moved);
            return undefined;
          };
          guard();
          const why=await page.take(sheet.layout(),own,guard);
          if(why)throw Error(why);
        }
      }
      if(token===this.token)this.reset(skipped>0?"Skipped "+skipped+(skipped===1?" piece":" pieces")+". Only unchanged pieces can be taken back.":"");
    }catch(e){if(token===this.token)this.show("done",words(e));}
  }
}
