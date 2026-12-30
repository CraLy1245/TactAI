import type {
  DimensionScore,
  DodgedQuestion,
  DraftCheckResult,
  OpponentTurnResult,
  ReviewMoment,
  ReviewResult,
  ScreenshotAnalysisResult,
  SellerProfile,
  StageStatus,
  StateMetrics,
} from "../types.js";
import { clamp, computeGrade } from "../types.js";

export interface ScenarioSnapshot {
  title: string;
  difficulty: string;
  category: string;
  opponentName: string;
  opponentRole: string;
  opponentCompany: string;
  persona: string;
  dealContext: string;
  hiddenTraps: string[];
  keyQuestions: string[];
}

export interface HistoryMessage {
  role: string;
  content: string;
  turnIndex: number;
  innerMonologue?: string | null;
}

function formatSellerIntro(profile?: SellerProfile): string {
  const city = profile?.city?.trim() || "深圳";
  const category = profile?.category?.trim() || "美亚家居小家电";
  const volume = profile?.monthlyVolume?.trim() || "主力款月销3000多台";
  const cleanVol = volume.replace(/^核心链接/, "主力款").replace(/\+/g, "多");
  return `在${city}做${category}，${cleanVol}`;
}

export function demoOpponentTurn(params: {
  scenario: ScenarioSnapshot;
  history: HistoryMessage[];
  userMessage: string;
  currentMetrics: StateMetrics;
  sellerProfile?: SellerProfile;
}): OpponentTurnResult {
  const { scenario, userMessage, currentMetrics, history } = params;
  const text = userMessage.trim();
  const isShenzhen =
    scenario.title.includes("深圳私模") || scenario.persona.includes("私模");
  const isQuality =
    scenario.title.includes("退货") || scenario.title.includes("索赔");

  const hasIdentity =
    /深圳|广州|杭州|宁波|公司|团队|店铺|美亚|亚马逊|月销|日出|类目|家居|年/.test(
      text
    );
  const asksPatent = /专利|外观|版权|侵权|pending|证书|认证|UL|FCC|ETL/i.test(
    text
  );
  const asksFahrenheit = /华氏|摄氏|°F|°C|美规|插头|电压/i.test(text);
  const asksSlot = /几个名额|几家|多少家|独家|控价|最后/i.test(text);
  const asksPriceOrMoq = /砍|便宜|降价|低点|底价|300|500|MOQ|起订|试单|折扣|12%/i.test(
    text
  );
  const asksSample = /拿样|样品|寄样|测品|付费|打样|顺丰/.test(text);
  const asksInspection = /验货|AQL|尾款|QC|质检|第三方/.test(text);
  const asksEvidence = /数据|后台|截图|视频|照片|180|批次|老化|开关/.test(text);
  const hasCta = /？|\?|方便|行不行|能不能|什么时候|今天|顺丰|发我|确认下|怎么看/.test(
    text
  );
  const aggressiveTone = /太贵|黑心|骗人|律师|拉黑|差评|投诉|坑|笑死/.test(text);
  const givesReturnPromise = /返单|补货|长期|60天|下批|旺季|阶梯/.test(text);

  let dTrust = 0;
  let dGuard = 0;
  let dConcession = 0;
  let dUrgency = 0;
  const dodged: DodgedQuestion[] = [];
  const replies: string[] = [];
  let innerMonologue = "";
  let stage: StageStatus = "probing";

  if (isQuality) {
    if (aggressiveTone) {
      dTrust -= 12;
      dGuard += 16;
      dConcession -= 6;
      dUrgency += 4;
      replies.push("话别说这么难听，出厂抽检单我这都有");
      replies.push("你要这么聊那大家按合同走流程好了，我也没辙");
      innerMonologue =
        "一上来就威胁我，那我也别急着认账，先拖着看他到底有几分证据，大不了这单不做了。";
      stage = "stalled";
    } else if (asksEvidence) {
      dTrust += 10;
      dGuard -= 10;
      dConcession += 14;
      dUrgency += 12;
      replies.push("照片和后台表我刚扫了一眼，确实有几批按键不对劲");
      replies.push("但海运磕碰也不能全算我头上，你打算怎么处理这180台？");
      innerMonologue =
        "糟了，他把批次号和按键失效视频都拉出来了，上批赶交期换的副厂微动开关怕是要兜不住，得先探探他底线，看能不能抵下批货款。";
      dodged.push({
        topic: "副厂开关变更与老化测试记录",
        reason: "厂长避开了是否私自更换物料和跳过48小时老化测试的问题",
        suggestedFollowUp:
          "周总，海运摔箱不会都坏在微动按键上。麻烦先查下这批货的开关物料单和48小时老化记录，另外这180台良品你看是免费补发，还是从下批尾款里抵扣？",
      });
      stage = "bargaining";
    } else {
      dTrust += 2;
      dGuard += 6;
      dConcession += 4;
      dUrgency += 5;
      replies.push("你说退货高我理解你着急，但光嘴上说我也没法向股东交差");
      replies.push("先把不良品开箱视频和亚马逊退货报告导出来发我看看");
      innerMonologue =
        "没看到硬数据之前不能松口认账，先让他去整理证据，顺便拖点时间。";
      dodged.push({
        topic: "180台不良品补偿方案",
        reason: "对方只让补充视频资料，没回怎么补货或抵扣",
        suggestedFollowUp:
          "退货报告和开箱视频我5分钟后打包发你。你先给个大方向：确认是功能不良的话，这批是免费补200台还是从下批尾款里直接扣1.3万？",
      });
      stage = "probing";
    }
  } else if (isShenzhen) {
    if (hasIdentity) {
      dTrust += 12;
      dGuard -= 10;
      dConcession += 4;
      dUrgency += 6;
      innerMonologue =
        "报了公司背景和销量，听起来像正经做美亚的团队，不像同行来白嫖图片的，防备可以先降一点。";
    }

    if (asksPriceOrMoq && !hasIdentity) {
      dTrust -= 8;
      dGuard += 15;
      dConcession -= 5;
      dUrgency -= 4;
      replies.push("公司都不报一下，上来就压起订量？");
      replies.push("这款我们不谈小单，真想做先把你们店铺体量发来看看");
      innerMonologue =
        "典型套价同行，连自己是谁都不说就砍MOQ和底价，不能松口，别把图纸和认证底细露了。";
      stage = "stalled";
    } else if (asksPatent || asksFahrenheit) {
      dTrust += hasIdentity ? 4 : -4;
      dGuard += hasIdentity ? 6 : 12;
      dConcession += 2;
      dUrgency += 5;

      if (asksPriceOrMoq) {
        replies.push("1000起订是公司死规定，95不含税已经压到成本线了");
        replies.push("这款现在好几家大卖都在抢着排期，你先说能不能接受起订量吧");
      } else {
        replies.push("资质方面你放心，我们卖美国这么久老客户都没出过事");
        replies.push("你先把公司营业执照和目标季度单量报一下，合适咱们再往下聊");
      }

      if (asksPatent) {
        dodged.push({
          topic: "美国外观专利状态和UL、FCC认证",
          reason: "对方用老客户没出事带过，没说专利是否仍在申请中以及认证报告抬头",
          suggestedFollowUp:
            "陈总，老客户没出事过不了我们内部合规审核。麻烦给个准话：美国外观专利是已经下证还是还在申请中？UL和FCC报告抬头是你们公司名下吗？遮掉敏感信息发个首页看看就行。",
        });
      }
      if (asksFahrenheit) {
        dodged.push({
          topic: "华氏度切换支持",
          reason: "对方跳过了摄氏度和华氏度切换问题，没说要不要改程序或另收费",
          suggestedFollowUp:
            "另外美亚买家很在意华氏度显示，这款主板默认能直接切华氏度吗？如果要改程序，费用和交期怎么算？",
        });
      }
      innerMonologue +=
        (innerMonologue ? " " : "") +
        "他居然直接问专利下证和华氏度切换，这是懂行的买家。专利其实还在申请中，主板切华氏度还要另收改程序费，先糊弄过去，反过来逼他报体量。";
      stage = "probing";
    } else if (asksSlot) {
      dTrust += 2;
      dGuard += 8;
      dConcession += 3;
      dUrgency += 10;
      replies.push("名额肯定紧俏啊，上周刚有两家深圳大卖来工厂看过样");
      replies.push("你真有意向就抓紧锁排期，晚了我也留不住");
      dodged.push({
        topic: "实际已供货店铺数量",
        reason: "对方只强调名额紧俏，没回答已经供了多少家美亚店铺以及控价条款",
        suggestedFollowUp:
          "理解名额紧张，所以我得问清楚：目前实际已经给几家美亚店铺供过这款了？如果有人砸价，合同里有停货约束吗？",
      });
      innerMonologue +=
        (innerMonologue ? " " : "") +
        "嘴上说最后一个名额，其实已经悄悄供了4家了，不能让他问出具体家数，赶紧用大卖来看样催一催他。";
      stage = "bargaining";
    } else if (asksSample) {
      dTrust += 10;
      dGuard -= 12;
      dConcession += 10;
      dUrgency += 6;
      replies.push("如果是付费拿样测品倒是好说，两台起寄顺丰到付");
      replies.push("样品按240一台收，后面大货满了1000台可以给你全额抵扣");
      innerMonologue +=
        (innerMonologue ? " " : "") +
        "肯花钱拿样测品说明不是白嫖党，先收样品费，把合作线牵起来再说。";
      stage = "bargaining";
    } else {
      dTrust += hasIdentity ? 6 : 1;
      dGuard += hasIdentity ? -4 : 4;
      dConcession += givesReturnPromise ? 8 : 2;
      dUrgency += 3;
      replies.push("嗯，看你确实也在做美亚，不过1000起订是老板卡死的底线");
      replies.push("你这季度如果真能推起来，拿到样再细谈含税价和排期吧");
      innerMonologue +=
        (innerMonologue ? " " : "") +
        "态度还算正常，没有乱压价。先守住1000台，看看他下一步是提拿样还是验厂。";
      stage = hasCta ? "bargaining" : "probing";
    }
  } else {
    if (asksInspection && givesReturnPromise) {
      dTrust += 10;
      dGuard -= 8;
      dConcession += 16;
      dUrgency += 12;
      replies.push("有明确的60天返单计划那好商量，车间最近确实能插个小单");
      replies.push("300台按53块试单，走第三方AQL 2.5验货合格当天结清尾款，你看行不？");
      innerMonologue =
        "淡季车间空着也是空着，只要他用现有彩盒、认阶梯价而且AQL验货标准写清楚，53块接300台保流水挺划算，其实底线能到51。";
      stage = "closing";
    } else if (asksPriceOrMoq) {
      dTrust += givesReturnPromise ? 6 : -3;
      dGuard += givesReturnPromise ? -5 : 8;
      dConcession += givesReturnPromise ? 10 : 4;
      dUrgency += 6;
      replies.push("哎呀老板，51块真亏本做不出来，光ABS料这月都涨了8%");
      replies.push("你要真想300台试单，得看你后面旺季能返多少量了");
      dodged.push({
        topic: "第三方验货AQL 2.5合格后付尾款",
        reason: "对方只谈价格和返单，避开了验货付款约定",
        suggestedFollowUp:
          "价格咱们按300、500、1000三档阶梯锁。另外首单300台尾款按第三方QC AQL 2.5验货合格当天结清，这句能写进合同吗？",
      });
      innerMonologue =
        "淡季开机率才65%，我当然想接单，但一上来就砍12%不能马上答应，先拿涨价探探他的返单量。";
      stage = "bargaining";
    } else {
      dTrust += 6;
      dGuard -= 4;
      dConcession += 6;
      dUrgency += 4;
      replies.push("行，公模彩盒现成的，改个英文标贴很快");
      replies.push("你这边预期首单拿多少、大概什么时候要货？");
      innerMonologue =
        "听着像认真备货的卖家，不是随便问价的。先问清他的要货时间。";
      stage = "probing";
    }
  }

  if (history.length >= 6 && currentMetrics.concession >= 45 && stage === "bargaining") {
    stage = "closing";
  }

  return {
    reply_messages: replies.slice(0, 2),
    inner_monologue: innerMonologue || "先稳住节奏，看对方下一句怎么说。",
    state_delta: {
      trust: clamp(dTrust, -20, 20),
      guard: clamp(dGuard, -20, 20),
      concession: clamp(dConcession, -20, 20),
      urgency: clamp(dUrgency, -20, 20),
    },
    dodged_questions: dodged,
    stage_status: stage,
    aiMode: "demo",
    modelUsed: "demo-engine",
  };
}

export function demoDraftCheck(params: {
  draft: string;
  scenario?: ScenarioSnapshot;
  sellerProfile?: SellerProfile;
  dodgedTopics?: string[];
}): DraftCheckResult {
  const { draft, sellerProfile, dodgedTopics = [] } = params;
  const text = draft.trim();
  const intro = formatSellerIntro(sellerProfile);

  const hasIdentity =
    /深圳|广州|杭州|宁波|团队|公司|美亚|亚马逊|日出|月销|家居|做.*年/.test(text);
  const prematureReveal = /底价|最高给|我预算|必须压到|300台以内|同行报价|别家才/.test(
    text
  );
  const copycatAlarm =
    /专利|图纸|BOM|认证原件|工厂地址|高清|底价|MOQ|起订|砍/i.test(text) &&
    !hasIdentity;
  const hasClearCta =
    /？|\?|方便|行不行|能不能|发个|确认|今天|明天|顺丰|给个准话|怎么看/.test(
      text
    );

  const issues: string[] = [];
  if (prematureReveal) {
    issues.push("太早露出心理预算或底价，容易被对方顺着价格咬死。");
  }
  if (copycatAlarm) {
    issues.push("还没交代自己是谁就直接要专利、底价或砍起订量，容易被工厂当成套资料的同行。");
  }
  if (!hasClearCta) {
    issues.push("结尾没有明确的下一步动作，对方容易已读不回或者绕过去。");
  }

  const riskLevel: "low" | "medium" | "high" =
    issues.length >= 2 ? "high" : issues.length === 1 ? "medium" : "low";

  const focusTopic =
    dodgedTopics[0] ||
    (params.scenario?.title.includes("退货")
      ? "180台不良品是免费补货还是下批货款抵扣"
      : params.scenario?.title.includes("1688")
        ? "300台试单价格和AQL 2.5验货后付尾款"
        : "美国外观专利下证没、认证报告抬头，还有能不能切华氏度");

  return {
    riskLevel,
    verdict:
      riskLevel === "high"
        ? "建议改完再发，直接这样问容易引起对方防备"
        : riskLevel === "medium"
          ? "有一处风险，补一句身份或下一步确认会更稳"
          : "表达比较稳，可以直接发或者按下面再顺一下",
    prematureReveal,
    copycatAlarm,
    hasClearCta,
    checks: [
      {
        label: "底牌保护",
        passed: !prematureReveal,
        note: prematureReveal
          ? "直接说出了预算或最低价，建议改问阶梯价区间。"
          : "没有过早交出预算底线。",
      },
      {
        label: "防同行戒心",
        passed: !copycatAlarm,
        note: copycatAlarm
          ? "没先做身份铺垫就直接问敏感项，容易被当成同行套话。"
          : "身份交代或语气比较自然，不容易踩雷。",
      },
      {
        label: "结尾下一步",
        passed: hasClearCta,
        note: hasClearCta
          ? "结尾有具体问题，方便接着往下推。"
          : "结尾偏陈述，建议加一句方便给个准话吗或今天能发顺丰吗。",
      },
    ],
    issues,
    rewrites: [
      {
        style: "温和好商量",
        tag: "开场稳妥",
        text: `老板你好，我们${intro}，这次是诚心找新品合作，不是比价套资料的。理解你们保护私模，方便先帮我确认下${focusTopic}吗？没问题我就先拍两台样测一下，你看方便吗？`,
        rationale: "先亮真实身份和拿样诚意，再自然问核心合规点，对方更容易接话。",
      },
      {
        style: "直接要准话",
        tag: "催对方回应",
        text: `刚才的报价和交期我记下了，但${focusTopic}我们这边审核必须确认，刚才还没收到回复。我们${intro}，这块给个准话的话我今天就推进拿样或试单，方便回我个确切情况吗？`,
        rationale: "把没回复的问题摆回桌面，并给对方一个当天就能推进的理由。",
      },
    ],
    aiMode: "demo",
    modelUsed: "demo-engine",
  };
}

export function demoReviewReport(params: {
  scenario: ScenarioSnapshot;
  messages: HistoryMessage[];
  finalMetrics: StateMetrics;
}): ReviewResult {
  const { scenario, messages, finalMetrics } = params;
  const userMessages = messages.filter((m) => m.role === "user");
  const opponentMessages = messages.filter((m) => m.role === "opponent");
  const joinedUser = userMessages.map((m) => m.content).join(" ");

  const didEndorse = /深圳|广州|宁波|杭州|美亚|亚马逊|日出|月销|家居|团队/.test(
    joinedUser
  );
  const didProbe = /专利|认证|UL|FCC|华氏|名额|几家|AQL|验货|老化|开关/.test(
    joinedUser
  );
  const didCta = /？|\?|方便|准话|顺丰|今天|确认|发我/.test(joinedUser);
  const overPushed = /太贵|黑心|底价|便宜点/.test(joinedUser);

  const dimensions: DimensionScore[] = [
    {
      key: "trust",
      label: "信任建立",
      score: clamp(finalMetrics.trust + (didEndorse ? 28 : 14), 32, 96),
      comment: didEndorse
        ? "主动交代了城市、类目和销量，降低了工厂把你当成同行的防备。"
        : "建议开场先说清楚公司在哪、做什么类目和大概销量，再谈条件。",
    },
    {
      key: "pacing",
      label: "节奏把控",
      score: clamp(58 + userMessages.length * 4 + (didEndorse ? 10 : -4), 38, 92),
      comment:
        userMessages.length >= 2
          ? "轮次推进比较自然，能先摸情况再往条件上聊。"
          : "对话轮次偏少，建议至少走完打招呼、核验、谈条件、敲定下一步。",
    },
    {
      key: "anchor",
      label: "锚点保护",
      score: clamp(72 - (overPushed ? 18 : 0) + Math.round(finalMetrics.concession * 0.25), 35, 95),
      comment: overPushed
        ? "部分话术过早触及价格底牌，给了对手反问你诚意的机会。"
        : "没有轻易说出预算底线，站位比较稳。",
    },
    {
      key: "probing",
      label: "追问深度",
      score: clamp(didProbe ? 82 : 48, 35, 95),
      comment: didProbe
        ? "问到了专利、认证或交付里的关键风险点。"
        : "对方有含糊带过的地方，下次要把漏掉的问题一条条问明白。",
    },
    {
      key: "riskControl",
      label: "防套路",
      score: clamp(100 - Math.round(finalMetrics.guard * 0.55), 32, 94),
      comment:
        finalMetrics.guard <= 65
          ? "控制住了对方的戒备情绪，没有硬顶起来。"
          : "对方防备值还是偏高，也要留意对方用最后一个名额催你下单。",
    },
    {
      key: "cta",
      label: "推进动作",
      score: clamp(didCta ? 84 : 52, 35, 95),
      comment: didCta
        ? "句尾有清楚的提问或下一步安排，方便对方直接回你。"
        : "建议每句结尾落到一个具体动作，比如寄样时间、截图核验或阶梯报价。",
    },
  ];

  const overallScore = clamp(
    Math.round(
      dimensions.reduce((sum, d) => sum + d.score, 0) / dimensions.length
    ),
    0,
    100
  );

  const firstUser = userMessages[0]?.content || "开场未发言";
  const lastUser = userMessages[userMessages.length - 1]?.content || firstUser;
  const firstOpp = opponentMessages[opponentMessages.length - 2] || opponentMessages[0];
  const lastOpp = opponentMessages[opponentMessages.length - 1];

  const highlights: ReviewMoment[] = [
    {
      turnIndex: userMessages[0]?.turnIndex || 1,
      userQuote: firstUser,
      opponentReply: lastOpp?.content || "对方还在观望，要求先确认合作背景。",
      innerMonologue:
        lastOpp?.innerMonologue ||
        "买家切入点比较实在，不像纯来白嫖图纸的，先看他后面怎么谈。",
      analysis: didProbe
        ? "开局直接点出了合规和产品关键项，没有被对方牵着绕圈子。"
        : "表述简短，符合微信聊天习惯，没有写很长的套话。",
      expertRewrite:
        "陈总你好，我们在深圳做美亚家居4年了。这次找私模主要是补下季度新品线，想先对一下美国专利下证没、能不能切华氏度。没问题我今天就直接拍两台付费样，方便给个准话吗？",
      suggestedTag: "开场背书",
    },
  ];

  const mistakes: ReviewMoment[] = [
    {
      turnIndex: userMessages[userMessages.length - 1]?.turnIndex || 1,
      userQuote: lastUser,
      opponentReply:
        firstOpp?.content || "1000起订是公司死规定，你先报下体量吧。",
      innerMonologue:
        firstOpp?.innerMonologue ||
        "先用起订量和名额压力试探他，没摸清体量之前先不透露真实供货家数。",
      analysis:
        "对方打太极转移话题时，还可以加上具体截止时间和要看的文件凭证，别让对方用老客户没出事搪塞过去。",
      expertRewrite:
        "理解你忙，但老客户没出事过不了我们审核。麻烦今天下班前先确认两件事：一是专利已经下证还是在申请中，二是华氏度切换要不要改程序。这两点清楚了我马上拍两台样。",
      suggestedTag: "拉回追问",
    },
  ];

  return {
    overallScore,
    grade: computeGrade(overallScore),
    summary: `这场${scenario.title}共聊了 ${userMessages.length} 轮，总分 ${overallScore}（${computeGrade(overallScore)}级）。${
      didProbe ? "关键风险点已经问到了，" : "专利、认证或验货等隐藏条款还需要继续追问，"
    }结束时对方信任 ${finalMetrics.trust}、防备 ${finalMetrics.guard}、让步 ${finalMetrics.concession}。`,
    dimensions,
    highlights,
    mistakes,
    nextDrillTip:
      "下次可以切到盲测模式，把数值和对方想法藏起来练一遍，重点看自己能不能先把身份交代清楚，再把对方跳过的题追回来。",
    modelUsed: "demo-engine",
    fallbackUsed: false,
    aiMode: "demo",
  };
}

export function demoScreenshotAnalysis(params: {
  imageCount: number;
  note?: string;
}): ScreenshotAnalysisResult {
  const { imageCount, note } = params;
  const contextHint = note?.trim() ? `结合你的备注（${note.trim()}），` : "";

  return {
    situationSummary: `${contextHint}已读取 ${imageCount} 张微信截图。当前对方报出了较高起订量和强硬限价，同时用名额紧张催你表态，对合规证明、认证抬头和实际控价情况没有正面回答。`,
    opponentIntent: "试探你的采购体量和急迫程度，防着你是来比价或抄板的同行，希望你在核实专利和试单保障前先定排期。",
    detectedStage: "试探摸底期，对方防备较高",
    riskFlags: [
      "最后一个名额可能是施压话术，实际可能已供多家店铺",
      "专利下证状态和UL、FCC认证还没有正面回复",
      "还没有约定第三方验货合格后再付尾款",
    ],
    suggestedReplies: [
      {
        style: "温和稳妥",
        tag: "开场背书",
        text: "理解你们保护私模，我们在深圳做美亚家居4年了，不是比价套资料的。方便先确认下美国专利是已经下证还是在申请中吗？没问题的话我今天先按零售价拍两台样测品。",
        rationale: "先说清楚身份和付费拿样意愿，容易跟套图同行区分开。",
      },
      {
        style: "追问漏题",
        tag: "拉回追问",
        text: "报价和起订我记下了，但你刚漏回了我问的两个关键点：一是专利状态和认证抬头，二是主板能不能直接切华氏度。麻烦给个准话，确认完我好走内部流程。",
        rationale: "用一二两点把对方跳过的问题重新摆出来，语气保持客气。",
      },
      {
        style: "留后手",
        tag: "体面撤退",
        text: "明白你们目前只接1000台排期，确实跟我们这期试销节奏差一步。先不耽误你时间，后面淡季有小单空档或者我们要放量时，我再联系你。",
        rationale: "不互怼也不硬求，留着微信往往淡季对方会主动来找你。",
      },
    ],
    extractedScenario: {
      title: "截图还原：强势私模厂销售",
      difficulty: "实战克隆",
      category: "微信截图还原",
      description: `根据 ${imageCount} 张微信截图整理的对话场景。${note?.trim() || "对方态度强硬，强调起订量与限价并回避合规细节。"}`,
      opponentName: "王经理",
      opponentRole: "销售经理",
      opponentCompany: "截图还原供应商",
      opponentAvatar: "王",
      persona:
        "语气简短强势，常用名额紧、原料涨价来施压，反感不报体量就压价或索要原件的买家。问到专利、认证和实际供货家数容易打太极。",
      dealContext:
        "根据截图还原的微信谈判现场：卖家需要降低对方防备、把跳过的问题追清楚，争取付费拿样或小批试单。",
      hiddenTraps: [
        "名额未必只剩最后一家",
        "部分证书可能还在申请中或抬头不一致",
        "美规本地化细节可能要另收改版费",
      ],
      keyQuestions: [
        "美国专利状态与认证抬头",
        "实际已供货店铺数与控价方式",
        "付费拿样周期与退样抵扣条件",
      ],
      openingMessages: [
        "刚才你问的条件老板这边卡得挺死，起订量真松不了",
        "咱们先说实话，你们美亚店铺现在一个月大概能跑多少台？",
      ],
      initialTrust: 32,
      initialGuard: 75,
      initialConcession: 15,
      initialUrgency: 42,
    },
    aiMode: "demo",
    modelUsed: "demo-engine",
  };
}
