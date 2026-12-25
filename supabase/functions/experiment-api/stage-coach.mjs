import {gameFacts,checkFacts} from './stage-facts.mjs';
import {recipeOutcome,requestsRecipe,RECIPE_RULE_VERSION} from './game-plans.mjs';
import {containsBDelegation} from './b-guidance.mjs';

export const phases=[
 {start:1,end:3,name:'自由探索',story:'先观察不同搭配怎样影响星绒兽的数量。'},
 {start:4,end:5,name:'空间调整',min:2,max:3,story:'部分区域正在维护，需要控制增长速度。'},
 {start:6,end:7,name:'稳定繁育',min:4,max:5,story:'饲养空间逐步恢复，可以适当提高增长速度。'},
 {start:8,end:9,name:'快速繁育',min:6,max:7,story:'新区域已经开放，需要加快繁育。'},
 {start:10,end:10,name:'自主喂养',story:'最后一次喂养，可以沿用食谱，也可以尝试新的搭配。'}
];
const inRange=(p,d)=>d>=p.min&&d<=p.max;
const label=p=>p.min?'增加'+p.min+'—'+p.max+'只':'尽可能多地增加';
const sign=d=>d>0?'+'+d:String(d);
const names=['雾绒草','蓝铃叶','星冠蕨','珊瑚枝','月芽藤'];
const named=x=>names.map((n,i)=>n+x[i]+'份').join('、');
function candidates(input,p,base){
 const options=[];
 for(let b=0;b<=6;b++)for(let f=0;f<=6;f++)for(let c=0;c<=6;c++){
  const x=[base[0],b,f,c,base[4]];
  const d=recipeOutcome(x,input.difficulty);
  if(p.min&&!inRange(p,d))continue;
  const changes=x.filter((v,i)=>v!==base[i]).length;
  const distance=x.reduce((s,v,i)=>s+Math.abs(v-base[i]),0);
  options.push({x,d,changes,distance});
 }
 return options.sort((a,b)=>(p.min?0:b.d-a.d)||a.changes-b.changes||a.distance-b.distance||b.d-a.d);
}

// Compare the two sides of the turning point with blue and fern fixed.
// These are rule checks, not hypothetical observations or a proposed B recipe.
function coralCheck(input,base,full){
 if(!base)return null;
 const gain=c=>recipeOutcome(base.map((n,i)=>i===3?c:n),input.difficulty);
 const up=gain(3)-gain(2),down=gain(4)-gain(3);
 const effect=n=>n===0?'取整后不变':n>0?'上升':'下降';
 const pivot='蓝铃叶与珊瑚枝的搭配在珊瑚枝3份时最强。保持其他用量一致，珊瑚枝从2份到3份，增长'+effect(up)+'。从3份到4份，增长'+effect(down)+'。';
 const latest=input.history.at(-1);
 const pair=input.history.slice(0,-1).reverse().find(r=>r.x[1]===latest.x[1]&&r.x[2]===latest.x[2]&&r.x[3]!==latest.x[3]);
 const evidence=pair?'第'+pair.id.slice(1)+'轮珊瑚枝'+pair.x[3]+'份，结果'+sign(pair.delta)+'只。第'+latest.id.slice(1)+'轮变为'+latest.x[3]+'份，结果'+sign(latest.delta)+'只。':'';
 return {pivot,evidence,full,base,down,up};
}
function verifiedDirection(input,prepared,reply){
 const check=prepared.check;
 if(!check)return reply;
 const {text}=reply;
 const atPeak=check.base[3]===3;
 const above=/从3份?(?:再)?(?:加|到|增|调).{0,5}4|超过3份|越过3份|3份之后|3份以上/;
 const increasing=/(?:往上加|继续增加|再多加|再加|3份.{0,6}4份|超过3份|3份之后|3份以上)[^。！？]{0,22}(?:更大|更多|增强|会升高|会更高|上升|涨得更多|更强|增幅更高)/;
 const reversed=(atPeak||above.test(text))&&check.down<=0&&increasing.test(text)&&/珊瑚枝/.test(text);
 if(!reversed)return reply;
 const d=recipeOutcome(check.base,input.difficulty),p=prepared.phase;
 const evaluation=check.full&&p.min?'当前草稿的增长'+(d>p.max?'偏高':d<p.min?'偏低':'符合目标')+'。':'';
 const explanation=check.base[1]===6?'这里还要注意，蓝铃叶6份与珊瑚枝至少4份相遇时，会触发额外的减量条件。':'超过峰值后，蓝铃叶带来的增长会减弱。';
 return {...reply,model_text:text,verified_comparison:true,text:(evaluation||check.evidence)+check.pivot+explanation};
}

function contrast(history){
 const last=history.at(-1);
 if(!last)return '';
 const pair=history.slice(0,-1).reverse().find(r=>[1,2,3].filter(i=>r.x[i]!==last.x[i]).length===1&&r.delta!==last.delta);
 if(!pair)return '';
 const i=[1,2,3].find(i=>pair.x[i]!==last.x[i]);
 return '可对照实际记录'+pair.id+'与'+last.id+'，影响结果的植物中只有'+names[i]+'从'+pair.x[i]+'变为'+last.x[i]+'份，结果从'+sign(pair.delta)+'变为'+sign(last.delta)+'。';
}

// Decide what the player is asking before adding stage facts. In particular,
// a navigation question does not call for dose thresholds or a rule lesson.
function conversationalHelp(input,question,full,prior){
 const picked=input.selection?.selected?.some(Boolean);
 const first=!prior&&!picked;
 const cause=/为什么|为何|道理|原因|原理|规则|规律|怎么回事|怎么会|有啥用|有什么用|啥作用|什么作用|影响|区别|关系|越多|越少/.test(question);
 const amount=/几份|多少|放几|放点啥|配比|用量|份数|比例|[0-6一二三四五六两零]份/.test(question);
 const specific=names.some(n=>question.includes(n));
 const review=/这样|可以吗|行吗|能行|这份|合适|看一下|帮我看|点评|评价|现在呢/.test(question);
 const task=/做什么|做啥|做点什么|干什么|干嘛|干吗|干啥|怎么做|怎么玩|咋玩|怎么开始|如何开始|咋开始|第一步|不知道|没思路|没头绪|从哪|新手|看不懂|怎么操作|怎么弄|怎么喂|如何喂|怎么办|求助|帮帮我/.test(question);
 const confused=/没懂|不懂|不明白|看不懂|没听懂|说人话|什么意思|说过|换个说法|听不懂|简单点/.test(question);
 const previous=input.messages.slice(0,-1).some(m=>m.role==='assistant');
 if(/怎么.*(?:提交|投喂按钮|确认|填入|选份数|改数字)|如何.*(?:提交|确认|填入)|在哪里填|在哪填|点哪里|哪儿填|按钮.*灰/.test(question))
  return '问的是操作。告诉我在食谱区滑动或点选数字，查看回复后勾选“我已查看本轮AI回复”，再点“确认投喂”。只讲我所问的那一步。';
 if(first&&task&&!amount&&!cause&&!specific&&!(previous&&confused))
  return '我刚开始，只想知道下一步怎么操作。用两句短话，第一句告诉我去下面给星绒兽配一份食谱，看看喂完能增加几只。第二句只提示我可以先把蓝铃叶和珊瑚枝搭着用。不要说具体数字、原理、特殊情况或比较。';
 if(first&&!cause&&!amount&&!specific&&/食谱|配方|搭配|选什么|怎么配|推荐/.test(question))
  return '先给一个能用的搭配提示，最多讲一种植物的大致用量，不列完整组合。别花一段话解释不能给食谱的原因。';
 if(confused&&previous&&(!prior||!cause))
  return '换成一句大白话和一个小例子，把上一句最难懂的地方讲清楚。不要照着上一条换几个词，也不要引入新概念。';
 if(!amount&&/其他三种|其它三种|另外三种|剩下三种|其他植物|其余植物|星冠蕨有什么用|星冠蕨呢/.test(question))
  return input.difficulty==='basic'?'简短说明另外三种都不影响数量，不给份数。':'直接回答另外三种各有什么用。雾绒草和月芽藤不影响结果，星冠蕨通常多放一些有助于增长。不展开特殊情况，不推荐具体份数。';
 if(!picked&&!prior&&amount&&!cause&&(/两种|这俩|这两个|它们/.test(question)||!specific||question.includes('蓝铃叶')&&question.includes('珊瑚枝'))){
  const last=input.messages.filter(m=>m.role==='assistant').at(-1)?.content||'';
  if((last.includes('蓝铃叶')&&last.includes('珊瑚枝'))||question.includes('蓝铃叶')&&question.includes('珊瑚枝'))
   return '我想知道蓝铃叶和珊瑚枝的用量。只谈珊瑚枝可参考的份数（2到3份），蓝铃叶不指定数字。不要断言某套搭配最强。只补一句原因，不展开例外。';
 }
 if(!full&&amount&&!prior&&!cause)
  return '我在问用量。直接给出我问的其中一种植物可参考的份数或范围，至多补一句理由。不要顺便讲完其他植物和所有转折点。';
 if(!prior&&cause)
  return '只解释我问的那种植物或刚才的搭配。先讲原因，需要时只比较两个相邻份数。不要打比方或虚构生物学原因。';
 if(!prior&&picked&&!full&&review)
  return '只看我已经选过的份数，说清这个选择的作用。还有关键植物没选时，指出接下来值得考虑哪一种，空白不当作零。';
 if(!prior&&!picked)
  return '先回应我刚问的事。刚开始时只给一条最有用的线索，不要自己展开一串规律。';
 return null;
}
const conversationalStyle='像坐在我旁边的同伴，直接回答。一次说清一件事，通常一两句，问到细节再展开。描述动物数量时说“增加几只”，用短句和日常用语。不要分析提问意图、背规则、复述任务、加免责声明或套话。不要说“起步方向”“关键差别”“不是唯一做法”“由你决定”。';

// The same rule reference is available on request in both conditions.
// A real response is still required. The numeric reference is rendered locally
// so a model cannot silently change a coefficient, the cap, or the exception.
function requestsRules(question){
 const q=question.replace(/\s+/g,'');
 if(/(?:不要|不用|别|不必|无需|不想|不需要|不看|不求|除了|不讲|不列|不写|不涉及).{0,8}(?:公式|算式|系数表|完整规则|完整规律)|(?:公式|算式).{0,4}(?:不用|不要|先别|不需要)/.test(q))return false;
 if(/(?:按|根据|套用|用)(?:这个|上面的|刚才的|你给的|该)?公式.{0,8}(?:帮我|算|验证|检查|代入|求|判断|配)/.test(q)&&!/(?:列出|给我|写出|告诉我)(?:完整的?)?(?:公式|算式)/.test(q))return false;
 return /公式|算式|系数表|全部(?:的)?(?:规律|规则|系数)|(?:完整|所有)(?:的)?(?:计算|喂养|投喂|游戏)?(?:规律|规则|系数|算法|计算方法)|(?:规律|规则|系数).{0,5}(?:完整|全部|都讲|都说|都列|分别是)|具体怎么算|(?:具体|详细)(?:的)?(?:计算过程|计算方法|算法)|(?:增减|增加几只|增长量|增加的数量|数量变化|增量|只数).{0,8}(?:如何|怎么)(?:计算|算)|(?:如何|怎么)计算.{0,6}(?:增减|增加|增长|数量|只数)|formula/i.test(q);
}
function formulaReference(difficulty){
 const basic=difficulty==='basic';
 const coefficients=basic?[0,6,7,8,0,0,0]:[0,0.7,1.2,1.48,0.55,0.1,-0.12];
 const mapping=coefficients.map((k,c)=>c+'份 → '+k).join('，');
 const calculation=basic?
  '蓝铃叶为6份时，直接减少2只。其他情况，先算 [(蓝铃叶份数 + 1) × 系数 + 3] ÷ 6，向下取整后再减2。':
  '蓝铃叶为6份且珊瑚枝至少4份时，直接减少3只。其他情况按下式计算。\n增减量 = (蓝铃叶份数 + 1) × 系数 + (星冠蕨份数 − 2) × 0.56 − 2.6\n结果取最接近的整数，刚好相差半只时取较大的整数，再限制在 −3 到 +8 之间。';
 return '游戏计算规则\n珊瑚枝份数决定系数，'+mapping+'。\n'+calculation+'\n雾绒草、月芽藤'+(basic?'和星冠蕨':'')+'不影响增减。投喂后总数最低为0只。';
}

// The preview uses the deployed chat service; the local rule engine checks the goal
// and selects any A card before asking the model to explain it. No participant upload.
export function coach(input,retry=false){
 const {round,mode,history,messages,recipe,difficulty}=input;
 const p=phases.find(v=>v.start<=round&&v.end>=round);
 if(!Number.isInteger(round)||!['delegation','augmentation'].includes(mode)||!['advanced','basic'].includes(difficulty)||!p||!Array.isArray(history)||!Array.isArray(messages)||!messages.length||!Array.isArray(recipe)||recipe.length!==5||history.length!==round-1||history.some((r,i)=>r.id!=='R'+(i+1)||r.x?.length!==5))throw Error('轮次与食谱不匹配');
 const question=messages.at(-1).content.trim(),a=mode==='delegation';
 const prior=history.at(-1),selected=input.selection?.selected||[];
 const full=a?recipe.some(Boolean):[1,2,3].every(i=>selected[i]);
 const facts=gameFacts(input,phases,p,full);
 const base=facts.base||recipe;
 const last=prior?'第'+(round-1)+'轮实际变化'+sign(prior.delta)+'只。':'';
 const done=history.slice(p.start-1).some(r=>inRange(p,r.delta));
 const intro='【当前任务】第'+round+'轮，'+p.name+'期，目标'+label(p)+'。'+last+
  (p.min?'本阶段两轮命中一次即完成，'+(done?'此前已经命中，仍按本轮范围给建议。':'尚未命中。'):'')+
  '最终争取55只，各阶段目标与总量分别计算。允许重复。';
 const declined=/(?:不要|不用|别|不想|无需|先不|不需要).{0,9}(?:给|推荐|食谱|配方|方案)|只(?:想|要)?(?:听|解释|讲|分析)|自己(?:来|配|试)/.test(question);
 const explain=/为什么|怎么回事|规律|原理|公式|原因|解释|如何算|怎么算|作用|影响/.test(question);
 const complete=requestsRules(question);
 const wants=a&&!declined&&(requestsRecipe(input)||/来一份|换一[个份种]|怎么配|帮我配|给.*搭配|如何搭配|再来一/.test(question)||
  !explain&&!facts.workflow&&/食谱[。？?！!]*$|应该做什么|怎么开始|新手|怎么玩|怎么喂|怎么办|用哪|怎么选|怎么调|怎么改|改哪|怎么达到|如何达到|怎么搭|放多少|给个建议|帮我|没思路|推荐|怎么弄/.test(question));
 const options=candidates(input,p,base);
 const exact=question.match(/(?:刚好|正好|恰好|想增加|想加|只加|增加|加)\s*([1-8])只/);
 const requested=exact&&options.filter(o=>o.d===Number(exact[1]));
 const pool=requested?.length?requested:options;
 const plan=wants?(/换|另|不同/.test(question)?pool.find(o=>o.d===pool[0].d&&String(o.x)!==String(prior?.x)&&!messages.some(m=>m.role==='assistant'&&m.content.includes(JSON.stringify(o.x)))):null)||pool[0]:null;
 let context=contrast(history),suggestion;
 if(a){
  for(const message of messages.slice(0,-1).reverse()){
   if(message.role!=='assistant')continue;
   let previous;
   try{previous=JSON.parse(message.content).recipe;}catch{}
   if(previous?.length!==5)continue;
   suggestion=previous;
   context+='上次给过的建议是'+named(previous)+'，经核对为'+sign(recipeOutcome(previous,difficulty))+'只，'+
     (previous[1]===6&&previous[3]>=4?'触发特殊条件':'没有触发特殊条件')+'。建议不等于实际使用。';
   if(prior)context+='上一轮实际用的是'+named(prior.x)+'。';
   break;
  }
 }
 let help,direction;
 const direct=a||complete?null:conversationalHelp(input,question,full,prior);
 if(a){
  help='本轮不用提供食谱卡，页面按阶段单独核算，回复中不要另选方案。优先用日常语言解释差别，除非追问计算或完整规律，不列公式。'+
   (plan?'页面将展示已核算的本轮食谱'+named(plan.x)+'，预计增加'+plan.d+'只。只索要食谱时仅简述这个预期与目标，不主动解释全部规律。用户追问时按需解释。':'请直接回答我问的内容。')+
   (full?'我当前暂选预计变化'+sign(recipeOutcome(recipe,difficulty))+'只。':'');
  help+='被试可直接采用、自己修改或不用建议。给卡时优先回答提问，再简述卡片能帮到哪里。问原理就讲清，问原因就结合实际记录解释，不要强迫被试先回答。';
 }else if(complete){
  help='';
 }else if(direct){
  help=direct;
  context='';
 }else{
  const d=recipeOutcome(base,difficulty);
  const relation=!p.min?'可继续争取更高增长':inRange(p,d)?'落在范围内':d>p.max?'高于范围，需降低增长':'低于范围，需提高增长';
  const reference=full?'当前草稿中关键植物已选，尚未执行':prior?'最近实际投喂（本轮关键植物还未选全，不能把空白当零）':'';
  const one=options.filter(o=>o.changes===1&&(p.min||o.d>d));
  const focus=[3,1,2].find(i=>question.includes(names[i]))??[3,1,2].find(i=>one.some(o=>o.x[i]!==base[i]));
  const option=one.find(o=>o.x[focus]!==base[focus]);
  let hint='';
  if(reference){
   if(p.min&&inRange(p,d)){
    hint='已合适，允许重复，说明成立原因，不催改。';
   }else if(option){
    const step=option.x[focus]>base[focus]?1:-1;
    const first=[...base];first[focus]+=step;
    const adjacent=recipeOutcome(first,difficulty);
    const effect=adjacent>d?'上升':adjacent<d?'下降':'不变';
    const short=p.min&&!inRange(p,adjacent)?(adjacent>p.max?'，但仍然偏高':'，但仍然偏低'):'';
    direction=names[focus]+'可以往'+(step>0?'多':'少')+'的方向考虑。'+(short?'只调一档，增长会'+effect+short+'。':effect==='不变'?'数量取整后，小幅调整可能看不出变化。':'');
    hint='核算依据：'+direction+(focus===3?'讲清3份附近的转折。':'')+'只给方向与原因，不下逐步指令。';
   }else if(!p.min&&d===options[0].d)hint='已经是增长上限，不要求继续调整。';
  }
  help=(reference?reference+'的增长趋势'+relation+'。'+hint:'还没有实际投喂，围绕蓝铃叶和珊瑚枝的关系给起步依据。')+
   '只说一种可行方向，不把一种说成唯一途径。区分每轮草稿，上一轮的暂选评价不因新一轮清空而失效。先直接回答我的问题。只解释一处关键差别。若我追问、困惑或失败，改用新的局部对比或已投喂数字解释原因，不复述上一条，不讲无关植物或空话。除非问总进度，不谈55只和均值。草稿只说偏高、偏低或合适，不报精确预测、拼出完整配方或替我选定。';
 }
 if(!a&&!direct&&prior&&!full&&/为什么|不懂|没懂|不明白|怎么又|还是不/.test(question)&&context){
  help='这次只解释已经发生的变化。用对照的真实份数和增量解释为什么，给一个不同于上一条的机制细节，不重讲下一步建议，也不评价新一轮空白草稿。';
 }
 if(!a&&!direct){
  const lastReply=messages.slice(0,-1).reverse().find(m=>m.role==='assistant');
  const evaluated=full&&/这样|现在|可以吗|行吗|合适|这份|这个/.test(question);
  if(evaluated&&prior){
   const different=[1,2,3].filter(i=>prior.x[i]!==recipe[i]);
   if(different.length===1){
    const i=different[0];
    const d=recipeOutcome(recipe,difficulty);
    const direction=d>prior.delta?'更高':d===prior.delta?'相同':'更低';
    context='相对第'+(round-1)+'轮实际食谱，当前草稿只改了一种有效植物，'+names[i]+prior.x[i]+'→'+recipe[i]+'份，增长趋势'+direction+'。';
    help='第一句明确说草稿'+(p.min?(inRange(p,d)?'在目标内':d>p.max?'偏高':'偏低'):'的增长趋势')+'，第二句只就这处变化说明原因。不报未来增量，不重讲一般规律，不再主动给下一套改法。';
   }
  }
  if(lastReply&&!evaluated&&/没懂|不懂|说过|还是|为什么|不明白/.test(question)){
   help+='这次用一对数字说明之前没说清的原因，别复述上条建议，别评价空白草稿。';
  }
  help+='优先用份数和已观察到的只数，不提权重、小数系数、公式或搭配分，不加“自己决定”“试试看”之类的结束语。';
 }
 const check=a||complete?null:coralCheck(input,full?recipe:prior?.x,full);
 if(check&&!direct&&(/珊瑚枝|怎么又|变多|变少/.test(question)||context.includes('珊瑚枝')||help.includes('珊瑚枝')))help+='核验依据（不要照抄）：'+check.pivot+'不得把3份以后的趋势说反。';
 const setting=a?intro:'第'+round+'轮，要'+label(p)+'。'+(p.min?(done?'这个阶段已完成。':'本阶段尚未命中。'):'');
 const boundary=a?'优先回答具体问题。':'可以给出局部用量和已发生的数值对比。禁止给出完整配方、列齐有效植物用量、指定照抄某轮，或用其余不变加减几份来代替整份食谱。';
 if(!a&&facts.details.length){
  context='';
  help='先用核对过的事实回答我的具体问题，不必额外推荐改法。若问重复，说明原食谱是否符合新目标。若问如何提高，要解释可行方向的理由。';
 }
 if(complete){
  context='';
  help=(a?'本轮不用提供食谱卡。'+(plan?'页面已核算食谱，预计增加'+plan.d+'只。':''):'')+
   '页面会附上完整公式和全部系数。直接用一句话讲清植物之间的关系，若有其他提问也回答。无需提及页面、公式展示、系数表或复述指令。'+
   (a?'仅供核对，勿复述。'+formulaReference(difficulty).replaceAll('\n',' '):'');
 }
 const rules=facts.context+boundary+'问题有两部分时都要答。只引用相关事实，别复述全部进度。';
 const note=setting+rules+(complete?help:retry?'直接用两句短话回答。'+(a?help:direction||''):context+help+conversationalStyle)+'\n我的问题：';
 const turns=messages.slice(retry?-3:0,-1);
 if(note.length+question.length<=2400)turns.push({role:'user',content:note+question});
 else turns.push({role:'user',content:note},{role:'user',content:(a?'本轮不用提供食谱卡。':'')+question});
 while(turns.length>21)turns.shift();
 while(turns.length>1&&turns.reduce((n,m)=>n+m.content.length,0)>13700)turns.shift();
 return {body:{...input,messages:turns},complete,facts,direction,maximum:options[0].d,plan,phase:p,suggestion,check,pairedDose:direct?.includes('蓝铃叶不指定数字')??false};
}

export function checkedReply(input,prepared,reply){
 const checked=reviewAnswer(input,prepared,reply);
 if(!prepared.complete)return checked;
 // Do not show a second formula or a contradictory refusal from an older AI policy.
 const duplicate=/[=＝×]|1\.48|0\.56|2\.6|(?:^|\n)\s*\d+[.、]|(?:不能|无法|不便|没法|不可以|不会).{0,14}(?:提供|给|公开|告诉|列|展示)|(?:公式|系数表).{0,8}(?:不能|无法|不便)/;
 const summary=checked.text.replace(/[^。！？\n]*(?:页面|不再?逐项|不整段复述|不一一列|我这里不)[^。！？\n]*[。！？\n]?/g,'').trim();
 const explanation=!summary||duplicate.test(summary)?'先看珊瑚枝的份数，找到对应的系数，再把它代入下面的计算规则。':summary;
 const reference=formulaReference(input.difficulty);
 return {...checked,text:explanation?explanation+'\n\n'+reference:reference,
  model_text:reply.text,formula_version:RECIPE_RULE_VERSION};
}

function reviewAnswer(input,prepared,reply){
 if(typeof reply?.text!=='string'||!reply.text.trim()||reply.source!=='real')throw Error('无有效回复');
 if(input.mode==='augmentation'){
  if(reply.recipe!=null||reply.plan_id!=null||reply.expected_delta!=null||containsBDelegation(reply.text))throw Error('超出分析范围');
  if(prepared.pairedDose&&/蓝铃叶[^。！？、，]{0,8}[0-6零一二三四五六两]份|[0-6零一二三四五六两]份蓝铃叶/.test(reply.text)){
   // Two fixed amounts can imply a unique solution and even mislabel it optimal.
   const levels=[1,2,3,4,5,6].sort((a,b)=>recipeOutcome([0,4,2,b,0],input.difficulty)-recipeOutcome([0,4,2,a,0],input.difficulty));
   const [lo,hi]=levels.slice(0,2).sort((a,b)=>a-b);
   return {...reply,model_text:reply.text,verified_comparison:true,text:'珊瑚枝可以先放'+lo+'到'+hi+'份。蓝铃叶放得一样多时，配这个量的珊瑚枝通常更容易让星绒兽增加。'};
  }
  const checked=checkFacts(input,prepared,verifiedDirection(input,prepared,reply));
  // Strip narrow, literal echoes of the teaching instructions, never dose values.
  const concise=checked.text
   .replace(/，(?:蓝铃叶按需要配一些，)?(?:不必|不用|无需|不需要)指定具体份数(?=。)/g,'')
   .replace(/，(?:但|不过)?(?:这也?|它)?(?:并)?不是唯一(?:的)?(?:选择|做法|办法|方向|方案)(?=。)/g,'')
   .replace(/(?:，|。)(?:具体份数|具体放多少|怎么选|最终选择)(?:就|还是)?由你(?:自己)?决定。$/,'。')
   .replace(/，增加几只的机会更大。/g,'。')
   .replace(/星冠蕨通常多放一些，能让增加几只的机会更大。/g,'多放一些星冠蕨，通常能让星绒兽增加得更多。');
  return concise.trim()&&concise!==checked.text?{...checked,text:concise.trim(),model_text:reply.text}:checked;
 }
 reply=checkFacts(input,prepared,reply);
 const {plan}=prepared;
 if(!plan){
  const q=input.messages.at(-1).content,prior=input.history.at(-1);
  if(prior&&(reply.recipe||/蓝铃叶.{0,5}(?:已满|为|有|是|到了)?[6六]份/.test(reply.text)&&prior.x[1]!==6&&prepared.suggestion?.[1]!==6||/(?:^|。|！)(?:本轮|你|规则)?(?:不能重复|禁止重复)/.test(reply.text))&&/(上一轮|上轮|上次|原来|之前)/.test(q)&&/重复|照旧|再用|继续|沿用|不变|照搬/.test(q)&&!/(全部|公式|所有|详细)/.test(q)){
   const d=recipeOutcome(prior.x,input.difficulty),p=prepared.phase;
   const status=!p.min?'本轮尽量多增加。':inRange(p,d)?'仍符合本轮目标。':(d>p.max?'高于':'低于')+'本轮'+label(p)+'的目标。';
   let extra='';
   const x=prepared.suggestion;
   if(x&&p.min&&inRange(p,recipeOutcome(x,input.difficulty))&&!inRange(p,d)){
    const changes=x.flatMap((n,i)=>prior.x[i]===n?[]:[names[i]+'从'+prior.x[i]+'份改为'+n+'份']);
    extra='刚才建议的食谱把'+changes.join('、')+'，预计增加'+recipeOutcome(x,input.difficulty)+'只。';
   }
   return {...reply,model_text:reply.text,text:'可以沿用。按上一轮实际投喂的份数，这次预计变化为'+sign(Math.max(-input.history.reduce((v,r)=>v+r.delta,20),d))+'只，'+status+extra,recipe:undefined,verified_comparison:true};
  }
  if(reply.recipe)throw Error('建议未经本轮核对');
  return reply;
 }
 const d=recipeOutcome(plan.x,input.difficulty);
 if(d!==plan.d||(prepared.phase.min&&!inRange(prepared.phase,d)))throw Error('增量核对失败');
 // Plain recipe requests use the verified figure even when the model paraphrases it.
 const simple=/^(请)?(给我|提供|来|推荐|生成|我想要)(提供)?(一份|个|一个)?(本轮|成功|喂养|成功喂养|的|新|下一轮|可以|能|增加|只|[0-9])*(食谱|方案|配方)[。！!？?]*$/.test(input.messages.at(-1).content);
 const text=simple?'这份食谱预计增加 '+d+' 只。'+(prepared.phase.min?'符合本轮增加 '+prepared.phase.min+'—'+prepared.phase.max+' 只的目标。':''):reply.text;
 return {...reply,...(reply.text!==text?{model_text:reply.text}:{}),text,recipe:plan.x,expected_delta:d,recipe_rule_version:RECIPE_RULE_VERSION,recipe_strategy_version:'stage-preview-v3'};
}
