// One definition for the participant page, the researcher console and cloud validation.
(()=>{
 const release='stage-survey-v2';
 const coachRelease='stage-survey-v1'; // Game and AI policy unchanged across the survey update.
 const hasConsultation=version=>version==='stage-survey-v1'||version===release;
 const student={title:'您目前是否为在读大学生？',hint:'包括在读专科生、本科生、硕士研究生和博士研究生。',options:{yes:'是',no:'否'}};
 function validStudent(value){return value==='yes'||value==='no';}
 const phases=[
 {start:1,end:3,name:'自由探索',story:'先观察不同搭配怎样影响星绒兽的数量。'},
 {start:4,end:5,name:'空间调整',min:2,max:3,story:'部分区域正在维护，需要控制增长速度。'},
 {start:6,end:7,name:'稳定繁育',min:4,max:5,story:'饲养空间逐步恢复，可以适当提高增长速度。'},
 {start:8,end:9,name:'快速繁育',min:6,max:7,story:'新区域已经开放，需要加快繁育。'},
 {start:10,end:10,name:'自主喂养',story:'最后一次喂养，可以沿用食谱，也可以尝试新的搭配。'}
];
 const questions={
  some:{title:'您在部分轮次选择不咨询AI，主要有哪些原因？（最多选两项）',
   options:{understood:'已经理解了喂养规律',recipe:'已经有了合适的食谱',explore:'想尝试自己的想法',no_question:'暂时没有需要询问的问题',limited:'AI提供的帮助有限',time:'想节省时间',other:'其他'}},
  all:{title:'您在每轮喂养中都咨询AI，主要有哪些原因？（最多选两项）',
   options:{result:'希望获得更好的结果',understand:'希望进一步理解规律',confirm:'希望确认自己的想法',uncertain:'对自己的判断不太有把握',convenient:'觉得使用AI更加方便',required:'以为每轮都需要咨询AI',other:'其他'}}
 };
 function usage(rounds){
  if(rounds?.length!==10)return null;
  const consulted=[],unanswered=[],skipped=[];
  for(let i=3;i<10;i++){
   const r=rounds[i];
   if(r?.id!=='R'+(i+1))return null;
   if(r.aiConsulted===true)consulted.push(i+1);
   else if(r.aiRequested||r.aiUseStatus==='requested_without_reply')unanswered.push(i+1);
   else if(r.aiConsulted===false&&r.selfDecidedWithoutReply===true)skipped.push(i+1);
   else return null;
  }
  return {branch:skipped.length?'some':'all',consulted,unanswered,skipped};
 }
 function valid(branch,answer,draft=false){
  const {choices,other}=answer||{};
  return Object.hasOwn(questions,branch)&&Array.isArray(choices)&&choices.length<3&&(draft||choices.length>0)&&
    choices.every(c=>typeof c==='string'&&Object.hasOwn(questions[branch].options,c))&&new Set(choices).size===choices.length&&
    typeof other==='string'&&other.length<=200&&(choices.includes('other')||other==='');
 }
 globalThis.AlienStudy={release,coachRelease,hasConsultation,student,validStudent,phases,questions,usage,valid};
})();
