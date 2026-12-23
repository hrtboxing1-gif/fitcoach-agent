// FitCoach browser runtime: rule-based, no key required. Optional BYOK enhancement.
const LIB=[
 {name:"Dumbbell Bench Press",muscle:"chest",equip:"dumbbell",joint:"shoulder"},
 {name:"Incline Dumbbell Press",muscle:"chest",equip:"dumbbell",joint:"shoulder"},
 {name:"Push-Up",muscle:"chest",equip:"bodyweight",joint:"wrist"},
 {name:"Cable Fly",muscle:"chest",equip:"cable",joint:"shoulder"},
 {name:"Triceps Pushdown",muscle:"triceps",equip:"cable",joint:"elbow"},
 {name:"Overhead Extension",muscle:"triceps",equip:"dumbbell",joint:"elbow"},
 {name:"Goblet Squat",muscle:"legs",equip:"dumbbell",joint:"knee"},
 {name:"Romanian Deadlift",muscle:"legs",equip:"dumbbell",joint:"hip"},
 {name:"Walking Lunge",muscle:"legs",equip:"bodyweight",joint:"knee"},
 {name:"Lat Pulldown",muscle:"back",equip:"cable",joint:"shoulder"},
 {name:"Dumbbell Row",muscle:"back",equip:"dumbbell",joint:"elbow"},
 {name:"Seated Cable Row",muscle:"back",equip:"cable",joint:"elbow"}];
export const actions={
 website_find_exercises({muscle,equip}){return LIB.filter(e=>(!muscle||e.muscle===muscle)&&(!equip||e.equip===equip));},
 website_build_plan({exercises,minutes=45}){const n=Math.max(3,Math.min(exercises.length,Math.floor(minutes/9)));
  return exercises.slice(0,n).map((e,i)=>({...e,sets:i<2?4:3,reps:i<2?"6-10":"10-15",rest:"90s"}));},
 website_check_safety({plan}){const joints={};plan.forEach(e=>joints[e.joint]=(joints[e.joint]||0)+1);
  const flags=Object.entries(joints).filter(([,c])=>c>=3).map(([j,c])=>`${j} loaded ${c}x - consider swapping one`);
  return {ok:flags.length===0,flags,note:"Demo data only. Not medical advice."};}
};
export function parseGoal(text){const t=text.toLowerCase();
 const muscle=["chest","triceps","legs","back"].find(m=>t.includes(m))||"chest";
 const equip=t.includes("dumbbell")?"dumbbell":t.includes("cable")?"cable":t.includes("bodyweight")?"bodyweight":null;
 const minutes=parseInt((t.match(/(\d+)\s*min/)||[])[1]||"45",10);
 return {muscle,equip,minutes};}
export async function runNetwork(text,onStep=()=>{}){
 const goal=parseGoal(text);
 onStep("coach","Goal parsed: "+JSON.stringify(goal));
 let ex=actions.website_find_exercises(goal);
 if(ex.length<3){const rest=actions.website_find_exercises({muscle:goal.muscle}).filter(e=>!ex.includes(e));
  ex=[...ex,...rest];}
 onStep("exercise_picker",ex.map(e=>e.name).join(", "));
 const plan=actions.website_build_plan({exercises:ex,minutes:goal.minutes});
 onStep("planner",plan.length+" exercises scheduled");
 const safety=actions.website_check_safety({plan});
 onStep("safety_checker",safety.ok?"No conflicts":safety.flags.join("; "));
 return {goal,plan,safety};}
export async function validateNetwork(){
 const m=await (await fetch("./agent-manifest.json")).json();
 const n=await (await fetch(m.networks[0].hocon)).json();
 const names=n.tools.map(t=>t.name);
 if(!names.includes(m.networks[0].front_man))throw new Error("front_man missing");
 for(const t of n.tools)for(const ref of t.tools||[])
   if(!names.includes(ref)&&!actions[ref])throw new Error("unresolved tool "+ref);
 return {manifest:m,network:n};}
