import type {
  BuilderChatMessage,
  CustomizeChatResult,
  DimensionScore,
  DodgedQuestion,
  DraftCheckResult,
  MessageIntentDecode,
  ReviewMoment,
  ReviewReport,
  ScenarioDraft,
  ScreenshotAnalysisResult,
  ScreenshotSentenceDecode,
  SellerProfile,
  StageStatus,
  StateDelta,
  StateMetrics,
} from "../types";
import { clamp, computeGrade } from "../types";
import {
  alignOpeningIntents,
  inferOpponentSentenceIntent,
  inferUserSentenceIntent,
} from "./intentDecoder";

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
  intentTag?: string | null;
  latentIntent?: string | null;
}

export interface OpponentReplyBubble {
  content: string;
  intentTag: string;
  latentIntent: string;
}

export interface OpponentTurnOutput {
  user_intent: MessageIntentDecode;
  reply_bubbles: OpponentReplyBubble[];
  reply_messages: string[];
  inner_monologue: string;
  state_delta: StateDelta;
  dodged_questions: DodgedQuestion[];
  stage_status: StageStatus;
  aiMode: "gemini" | "demo";
  modelUsed: string;
}

export interface ReviewReportOutput
  extends Omit<ReviewReport, "id" | "sessionId" | "createdAt"> {}

export interface RandomScenarioOutput {
  scenario: ScenarioDraft;
  aiMode: "gemini" | "demo";
  modelUsed: string;
}

const RANDOM_SCENARIO_POOL: ScenarioDraft[] = [
  {
    title: "深圳私模小家电强硬控价",
    difficulty: "地狱级",
    category: "私模控价与资质核验",
    description:
      "1000起订、95元不含税、美亚限价 $45.99。销售声称只剩最后一个名额，其实已经供了4家，防备同行抄板且刻意回避专利和华氏度切换。",
    opponentName: "陈建国",
    opponentRole: "销售总监",
    opponentCompany: "深圳市华盛精密私模厂",
    opponentAvatar: "陈",
    persona:
      "深圳老牌私模家电厂销售总监，说话简短强势，最怕加微信的是同行套图抄板。对外咬死1000台起订、95元不含税、限价$45.99，回避专利下证状态和华氏度切换费用。",
    dealContext:
      "美亚厨房智能恒温小家电（私模），95元不含税出厂价，开专票加9个点，MOQ 1000台，交期35天。卖家需先交代真实身份，核实专利、UL认证和华氏度切换，争取低门槛拿样测试。",
    hiddenTraps: [
      "声称只剩最后一个名额，实际已悄悄供货4家美亚店铺",
      "美国外观专利仍在申请中，并未正式下证",
      "主板默认摄氏度，切华氏度需要改程序且另收改版费",
    ],
    keyQuestions: [
      "美国外观专利下证状态与侵权风险",
      "UL和FCC认证是否齐全且报告抬头一致",
      "是否原生支持华氏度切换",
      "真实已供货的亚马逊店铺数量",
    ],
    openingMessages: [
      "私模款资料发你了，现在就剩最后一个美亚名额",
      "1000起订95不含税，限价45.99。你们哪家公司做的，先报下体量吧",
    ],
    openingIntents: [
      {
        tag: "制造稀缺",
        intent: "先抛只剩最后一个名额制造紧迫感，让你不好意思细查实际已供货店铺数和专利状态。",
      },
      {
        tag: "锚定筛选",
        intent: "把1000台起订和95不含税的高锚点先钉死，同时反问公司和体量，甄别你是不是套图抄板的同行。",
      },
    ],
    initialTrust: 30,
    initialGuard: 78,
    initialConcession: 12,
    initialUrgency: 35,
  },
  {
    title: "宁波家居收纳淡季砍 MOQ",
    difficulty: "进阶",
    category: "淡季议价与试单条款",
    description:
      "工厂处于排产淡季，原报价58元、1000起订。目标压价12%并争取300台试单，要求第三方验货合格后付尾款。",
    opponentName: "林晓峰",
    opponentRole: "业务经理",
    opponentCompany: "宁波慈溪优品家居工厂",
    opponentAvatar: "林",
    persona:
      "浙江源头工厂业务经理，态度客气但算盘精明。淡季开机率只有65%，想接单保流水，但嘴上一直说原料涨价没利润。给出明确返单节奏和标准彩盒方案会愿意松口。",
    dealContext:
      "家居收纳公模改良款，原报58元含普票，MOQ 1000台，30%定金加70%出货前全款。目标压到51元左右，300台试单，并锁定AQL 2.5验货合格付尾款。",
    hiddenTraps: [
      "淡季车间空档多，其实有10%以上的议价空间",
      "直接硬砍不提返单计划会被原料涨价顶回来",
      "70%出货前付全款没有验货约束",
    ],
    keyQuestions: [
      "淡季交期与300、500、1000阶梯单价",
      "300台试单的彩盒与起订妥协方案",
      "第三方验货AQL 2.5合格后付尾款的书面约定",
    ],
    openingMessages: [
      "老板你好，最近原材料刚涨完，58块真没什么利润了",
      "车间开机都是1000台起排的，300台线都开不起来呀",
    ],
    openingIntents: [
      {
        tag: "成本挡箭",
        intent: "先用原材料涨价堵住你的砍价嘴，藏住淡季车间空档多、其实还有议价空间的底牌。",
      },
      {
        tag: "锚定门槛",
        intent: "拿开机成本卡死1000台门槛，试探你是不是真心备货、能不能拿出后续返单计划。",
      },
    ],
    initialTrust: 45,
    initialGuard: 55,
    initialConcession: 28,
    initialUrgency: 58,
  },
  {
    title: "东莞电子厂 12% 退货索赔",
    difficulty: "高压",
    category: "售后追责与扣款抵账",
    description:
      "大货上线3周后美亚退货率升到12%，180台按键失灵。厂长第一反应甩锅海运，需固定证据并谈免费补货或货款抵扣。",
    opponentName: "周志强",
    opponentRole: "厂长",
    opponentCompany: "东莞市锐科塑胶电子厂",
    opponentAvatar: "周",
    persona:
      "东莞中小厂老板，脾气急、重面子，出事爱先甩锅给海运和老外不会用。其实上批为了赶交期换了副厂微动开关并省了48小时老化测试。怕丢大客户后续返单。",
    dealContext:
      "上月出货1500台（单价72元，货值10.8万元），退货率12%约180台不良。目标在不闹翻的前提下争取免费补发180台加20台备损，或下批抵扣1.3万元货值。",
    hiddenTraps: [
      "赶交期偷换了副厂低价微动开关并跳过48小时老化测试",
      "一上来威胁发律师函会让老板彻底摆烂拉黑",
      "不能只接受口头保证，必须明确补偿金额与周期",
    ],
    keyQuestions: [
      "不良批次开关物料变更与老化测试记录",
      "180台不良品的免费补货或货款抵扣方案",
      "补货运费分摊及下批质检加严条款",
    ],
    openingMessages: [
      "退货率12%我真不太信，我们出厂前都抽检过的",
      "是不是海运摔了或者老外不会用？发来我先看看",
    ],
    openingIntents: [
      {
        tag: "否认定责",
        intent: "先用出厂抽检过给自己托底，尽量把问题定性为个例，掩盖上批省老化测试的隐患。",
      },
      {
        tag: "推责拖延",
        intent: "先往海运和消费者操作上甩锅，顺便探你手里有没有不良批次视频和后台报告。",
      },
    ],
    initialTrust: 25,
    initialGuard: 82,
    initialConcession: 10,
    initialUrgency: 45,
  },
  {
    title: "义乌露营装备开模费拉锯",
    difficulty: "进阶",
    category: "开模归属与返还条件",
    description:
      "想改一款折叠露营桌结构，工厂张口要4.8万模具费且模具合归厂里。目标谈下模具归属、分期付款和满量返还。",
    opponentName: "郑明辉",
    opponentRole: "项目主管",
    opponentCompany: "义乌拓野户外用品厂",
    opponentAvatar: "郑",
    persona:
      "义乌户外用品厂项目主管，习惯把模具费喊高留砍价空间。最怕买家只打样不下单，也想用这副新模具以后顺便接别的客户。",
    dealContext:
      "美亚折叠露营桌结构微改，厂方报价模具费4.8万元、单价64元、MOQ 1500台，模具归工厂。卖家目标压模具费到3.2万以内、明确独占使用权并约定累计满5000台全额返还。",
    hiddenTraps: [
      "实际开模外发成本约2.8万，报价留了大块水分",
      "不写清模具独家使用权，厂方可能半年后卖给同行",
      "修模和试模次数不封顶约定容易后续加价",
    ],
    keyQuestions: [
      "模具独家所有权与严禁转售条款",
      "模具费分阶段付款与满量返还门槛",
      "打样修模次数与T1出样周期",
    ],
    openingMessages: [
      "这个结构要新开两套铝模，模具费4万8少不了",
      "你要独占也行，但量得跟上来，不然厂里白忙活",
    ],
    openingIntents: [
      {
        tag: "虚报锚点",
        intent: "把外发约2.8万的模具成本喊到4.8万，留足砍价空间，先看你懂不懂行情。",
      },
      {
        tag: "绑定销量",
        intent: "嘴上松口能谈独占，但反过来用单量压你，为以后不写清独家或共用模具留后路。",
      },
    ],
    initialTrust: 40,
    initialGuard: 62,
    initialConcession: 25,
    initialUrgency: 48,
  },
  {
    title: "佛山灯具厂认证与旺季插单",
    difficulty: "高压",
    category: "合规认证与交期对赌",
    description:
      "Prime Day备货赶期，佛山灯具厂口头说有ETL认证且25天能交，但合同不愿写逾期赔付，认证编号也一直没发。",
    opponentName: "梁启华",
    opponentRole: "外贸总监",
    opponentCompany: "佛山光影照明科技",
    opponentAvatar: "梁",
    persona:
      "佛山老牌灯具厂外贸总监，说话客气圆滑，喜欢用老客户都在走美亚来回避证书细节。旺季排产紧，担心签逾期违约条款。",
    dealContext:
      "美亚LED落地灯补货1200台，单价86元。距离海运截仓仅剩30天。卖家必须拿到真实可查的ETL编号和报告抬头，并锁定分批出货和逾期空运分摊条款。",
    hiddenTraps: [
      "现有ETL报告覆盖的是老款驱动电源，新款并未重新报备",
      "当前产线实际排到了32天后，口头承诺25天存在跳票风险",
      "合同里只写不可抗力延期免责，没有违约约束",
    ],
    keyQuestions: [
      "新款驱动电源对应的ETL报告编号与有效期",
      "当前车间实际排产档期与首批分批交货日期",
      "逾期交货产生的空运差价分摊比例",
    ],
    openingMessages: [
      "Prime Day的单最近都挤一起了，你要现在不打定金我就先排老客户",
      "认证我们一直都有的，你放心下PO就行",
    ],
    openingIntents: [
      {
        tag: "排期施压",
        intent: "拿旺季插单和老客户排期催你立刻打定金，掩盖当前产线已经排满、容易延期的事实。",
      },
      {
        tag: "模糊回避",
        intent: "用一直都有口头打包票，避开新款驱动电源还没重新报备ETL认证的硬伤。",
      },
    ],
    initialTrust: 34,
    initialGuard: 68,
    initialConcession: 18,
    initialUrgency: 66,
  },
  {
    title: "厦门宠物智能硬件独家博弈",
    difficulty: "地狱级",
    category: "独家代理与返利对赌",
    description:
      "自动喂食器工厂要求签年度保底1.5万台才给美亚独家，且首年先收5万渠道保证金，拒绝开放App后台数据归属。",
    opponentName: "吴嘉诚",
    opponentRole: "渠道负责人",
    opponentCompany: "厦门萌芯智能科技",
    opponentAvatar: "吴",
    persona:
      "科技型工厂渠道负责人，懂品牌和亚马逊玩法，话术强势且爱画饼。手里有方案优势，打算借卖家的流量把新品推起来再收回自己做。",
    dealContext:
      "美亚智能宠物喂食器，出厂价158元，前台售价$89.99。对方要1.5万台年保底加5万保证金才给独家。卖家目标改按季度阶梯考核、取消纯保证金并确认App用户数据及售后权责。",
    hiddenTraps: [
      "保证金合同里退还条件模糊，完不成保底直接没收",
      "App固件与用户账号归厂方，卖家只负责引流卖货",
      "未约定新品升级版是否同步包含在独家范围内",
    ],
    keyQuestions: [
      "保证金改为季度试销考核或首单定金抵扣",
      "App服务器稳定性、故障赔付及数据使用边界",
      "同系列小改款和升级版的独家保护范围",
    ],
    openingMessages: [
      "这款美国市场利润率很漂亮，想拿独家的话年保底1万5起",
      "保证金5万是公司规矩，不然大家签了不推我也难办",
    ],
    openingIntents: [
      {
        tag: "画饼抬价",
        intent: "先用高利润率抬高你的预期，再把1.5万台年保底门槛立起来锁住你的销量承诺。",
      },
      {
        tag: "规则挡箭",
        intent: "把5万保证金包装成公司规矩，提前埋下完不成保底就很难退回的合同风险。",
      },
    ],
    initialTrust: 28,
    initialGuard: 80,
    initialConcession: 14,
    initialUrgency: 32,
  },
  {
    title: "泉州箱包厂旺季临时涨价",
    difficulty: "高压",
    category: "锁价违约与成本博弈",
    description:
      "上月谈好的报价42元，临近下返单工厂突然发微信称面料暴涨要涨到49元，否则不接排产。",
    opponentName: "蔡文杰",
    opponentRole: "业务经理",
    opponentCompany: "泉州恒远箱包制造",
    opponentAvatar: "蔡",
    persona:
      "福建泉州箱包厂老业务，知道买家正在热卖断货边缘，借原料波动试探性大幅提价。如果买家拿出市场布料行情和备选厂报价，他其实能接受小幅微调。",
    dealContext:
      "美亚旅行收纳背包第二批返单2000个，上次成交价42元。工厂突然喊涨7元（涨幅16.7%）到49元。卖家目标核实真实涨价比例，把单价压回43.5元以内并锁价60天。",
    hiddenTraps: [
      "实际牛津布涨幅不到2元每只，多喊的5元是趁断货抬价",
      "如果买家暴露已经断货3天，对方会咬死49元一分不让",
      "厂里担心这次不涨价，后面旺季人工费再涨会亏",
    ],
    keyQuestions: [
      "涨价7元的具体BOM拆解（面料、拉链、人工各涨多少）",
      "分批锁价方案与原材料回调机制",
      "当前备料能否先按原价消化一部分订单",
    ],
    openingMessages: [
      "老板不好意思啊，这周面料厂全涨价了，你那批返单得按49做",
      "旧价格42真做不了，你不确认的话车间明早先开别家的了",
    ],
    openingIntents: [
      {
        tag: "借涨抬价",
        intent: "借面料波动一口气加价7元，其实真实涨幅不到2元，想趁你热卖试探你的忍耐上限。",
      },
      {
        tag: "排期施压",
        intent: "用明早先开别家的最后通牒逼你放弃比价，趁慌乱把49元直接签下来。",
      },
    ],
    initialTrust: 32,
    initialGuard: 72,
    initialConcession: 20,
    initialUrgency: 60,
  },
  {
    title: "杭州蓝牙音频账期与拿样",
    difficulty: "进阶",
    category: "账期谈判与品质验证",
    description:
      "准备长期合作一款降噪耳机，目前对方要求款到发货且不退样品费。目标谈下月结30天或信用分期，并把退样条件写清楚。",
    opponentName: "沈静怡",
    opponentRole: "大客户经理",
    opponentCompany: "杭州声悦电子厂",
    opponentAvatar: "沈",
    persona:
      "杭州消费电子厂大客户经理，专业度高、看重财务规范和客户现金流信用。不吃硬压，但认可透明的数据、分阶段合作和逐步授信路径。",
    dealContext:
      "亚马逊北美蓝牙降噪耳机，单价78元，计划首批500台试销，稳定后月需2000台。对方要求100%款到发货且拿样不退。目标谈首单30%定金加验货合格付70%，第三批起申请月结30天。",
    hiddenTraps: [
      "公司对新客户严禁直接给月结，硬要账期会直接拒单",
      "拿样款280元其实大货满500台后可申请退回",
      "缺少BQB蓝牙认证说明，容易在上架后被下架",
    ],
    keyQuestions: [
      "BQB蓝牙认证与FCCID是否齐全可授权",
      "付费拿样费抵扣大货的具体数量门槛",
      "从现结过渡到月结30天的合作与授信条件",
    ],
    openingMessages: [
      "您好，新客户我们财务规定都是先款后货，账期暂时批不了",
      "样品单拍280一台，不走退换的，您看方便直接拍吗",
    ],
    openingIntents: [
      {
        tag: "规则挡箭",
        intent: "搬出财务规范拒绝新客户直接月结，避免承担坏账风险，留出分阶段授信的谈判空间。",
      },
      {
        tag: "测试诚意",
        intent: "先按280元不退换筛选白嫖党，其实大货满500台后样品费有申请退回的余地。",
      },
    ],
    initialTrust: 48,
    initialGuard: 52,
    initialConcession: 30,
    initialUrgency: 44,
  },
];

function formatSellerIntro(profile?: SellerProfile): string {
  const city = profile?.city?.trim() || "深圳";
  const category = profile?.category?.trim() || "美亚家居小家电";
  const volume = profile?.monthlyVolume?.trim() || "主力款月销3000多台";
  const cleanVol = volume.replace(/^核心链接/, "主力款").replace(/\+/g, "多");
  return `在${city}做${category}，${cleanVol}`;
}

export function demoRandomScenario(params: {
  difficulty?: string;
  category?: string;
  excludeTitles?: string[];
  sellerProfile?: SellerProfile;
}): RandomScenarioOutput {
  const { difficulty, excludeTitles = [] } = params;
  const normalizedDiff =
    difficulty && difficulty !== "随机" ? difficulty : null;

  let candidates = RANDOM_SCENARIO_POOL.filter((item) =>
    normalizedDiff ? item.difficulty.includes(normalizedDiff) : true
  );
  if (candidates.length === 0) {
    candidates = RANDOM_SCENARIO_POOL;
  }

  const unseen = candidates.filter(
    (item) => !excludeTitles.includes(item.title)
  );
  const pool = unseen.length > 0 ? unseen : candidates;
  const picked = pool[Math.floor(Math.random() * pool.length)];

  return {
    scenario: { ...picked },
    aiMode: "demo",
    modelUsed: "demo-engine",
  };
}

export function demoCustomizeScenarioChat(params: {
  messages: BuilderChatMessage[];
  sellerProfile?: SellerProfile;
  forceGenerate?: boolean;
}): CustomizeChatResult {
  const { messages, sellerProfile, forceGenerate = false } = params;
  const userMsgs = messages.filter((m) => m.role === "user");
  const allUserText = userMsgs.map((m) => m.content.trim()).join(" ");
  const hasSpecificInfo =
    /\d+|专利|认证|UL|FCC|ETL|MOQ|起订|退货|索赔|开模|模具|账期|涨价|交期|验货|尾款|私模|独家|灯|家电|包|宠物|户外|耳机|露营|家居|玩具|美妆/.test(
      allUserText
    );

  if (
    !forceGenerate &&
    userMsgs.length <= 1 &&
    allUserText.length < 12 &&
    !hasSpecificInfo
  ) {
    return {
      reply:
        "可以，你再补充两句：打算谈什么产品，对方大概卡你哪一点（比如报价高、起订量死、回避认证还是质量扯皮）？说完我马上给你搭出来。",
      ready: false,
      missingHints: ["产品和报价或起订量", "最难谈的点和期望难度"],
      scenarioDraft: null,
      aiMode: "demo",
      modelUsed: "demo-engine",
    };
  }

  const cityMatch = allUserText.match(
    /深圳|东莞|佛山|宁波|义乌|厦门|泉州|杭州|广州|中山|苏州|温州/
  );
  const city = cityMatch?.[0] || sellerProfile?.city?.trim() || "深圳";

  const productMatch = allUserText.match(
    /私模小家电|小家电|灯具|落地灯|台灯|露营桌|露营|户外|宠物|喂食器|耳机|蓝牙|箱包|背包|家居收纳|收纳|玩具|水杯|保温杯|充电宝|母婴|厨房|净水器|风扇|取暖器|模具/
  );
  const product =
    productMatch?.[0] || sellerProfile?.category?.trim() || "跨境爆品";

  const priceMatch = allUserText.match(
    /(?:报价|原价|要|喊|卖|单价|压到)\s*(\d+(?:\.\d+)?)\s*(?:元|块)/
  );
  const quotedPrice = priceMatch?.[1] || "";

  const moqMatch = allUserText.match(
    /(?:起订|MOQ|订)\s*(\d+)\s*(?:台|个|件|套)?/i
  );
  const moq = moqMatch?.[1] || "";

  const targetMoqMatch = allUserText.match(
    /(?:压到|降到|试单|首单)\s*(\d+)\s*(?:台|个|件|套)/
  );
  const targetMoq = targetMoqMatch?.[1] || "";

  const defectMatch = allUserText.match(/退货率?\s*(\d+%)/);
  const defectRate = defectMatch?.[1] || "";

  const isClaim = /退货|索赔|不良|质量|赔|甩锅|差评/.test(allUserText);
  const isPatent = /专利|侵权|UL|FCC|ETL|认证|合规|华氏/.test(allUserText);
  const isMold = /开模|模具|私模/.test(allUserText);
  const isDelivery = /交期|赶期|逾期|旺季|断货|截仓/.test(allUserText);
  const isTerms = /账期|月结|尾款|验货|AQL|定金/.test(allUserText);
  const isExclusive = /独家|保底|保证金|限价|控价/.test(allUserText);

  let difficulty = "进阶";
  let initialTrust = 42;
  let initialGuard = 58;
  let initialConcession = 26;
  let initialUrgency = 50;

  if (/地狱|极难|很强硬|非常难|死咬/.test(allUserText) || (isPatent && isMold)) {
    difficulty = "地狱级";
    initialTrust = 28;
    initialGuard = 78;
    initialConcession = 12;
    initialUrgency = 36;
  } else if (/高压|索赔|紧急|强硬|甩锅|涨价|交期|逾期/.test(allUserText) || isClaim) {
    difficulty = "高压";
    initialTrust = 30;
    initialGuard = 74;
    initialConcession = 16;
    initialUrgency = 56;
  }

  const category = isClaim
    ? "质量追责与索赔"
    : isExclusive
      ? "独家授权与控价"
      : isPatent
        ? "合规认证与核验"
        : isMold
          ? "私模开模与起订"
          : isDelivery
            ? "交期保障与对赌"
            : isTerms
              ? "账期与验货条款"
              : "报价与MOQ博弈";

  const surnames = ["陈", "林", "周", "吴", "郑", "黄", "梁", "张"];
  const surname = surnames[allUserText.length % surnames.length];
  const opponentRole = isClaim ? "厂长" : isMold ? "销售总监" : "业务经理";
  const opponentName = `${surname}${isClaim ? "志强" : isMold ? "建国" : "晓东"}`;
  const opponentCompany = `${city}${product.slice(0, 4)}源头工厂`;

  const hiddenTraps: string[] = [];
  const keyQuestions: string[] = [];

  if (isClaim) {
    hiddenTraps.push("上批货为了赶交期省掉了一道全检环节，但嘴上不会主动承认");
    hiddenTraps.push("一上来就发火或威胁走法律程序，对方会直接拖着不配合");
    keyQuestions.push("不良批次物料与质检记录核查");
    keyQuestions.push(
      defectRate
        ? `针对${defectRate}退货率的免费补货或扣款比例`
        : "不良品免费补货或下批货款抵扣方案"
    );
  }
  if (isPatent) {
    hiddenTraps.push("核心专利其实还在申请中，认证文件也有抬头不一致的风险");
    hiddenTraps.push("遇到没先报体量的买家就直接问证书，对方会怀疑是抄板同行");
    keyQuestions.push("美国专利真实下证状态");
    keyQuestions.push("UL、FCC或ETL认证报告编号及抬头");
  }
  if (isMold || isExclusive) {
    hiddenTraps.push("嘴上喊名额紧张，其实愿意配合多个卖家出货");
    hiddenTraps.push("不把独家范围和退样条件写清楚，后续很难维权");
    keyQuestions.push("实际已供货店铺数量与控价机制");
    keyQuestions.push("模具或私模独占使用权与返还门槛");
  }
  if (isTerms || moq || targetMoq || quotedPrice) {
    hiddenTraps.push("车间近期有一定空档，只要给出清晰返单预期仍有让步空间");
    hiddenTraps.push("对先验货后付尾款心存顾虑，怕买家故意挑刺压款");
    keyQuestions.push(
      targetMoq
        ? `${targetMoq}台试单阶梯价与包材要求`
        : "小批量试单阶梯单价与包材方案"
    );
    keyQuestions.push("第三方验货AQL标准合格后付尾款的书面条款");
  }
  if (isDelivery) {
    hiddenTraps.push("产线真实交期比口头承诺晚5到7天");
    keyQuestions.push("车间真实排产日期与分批出货方案");
    keyQuestions.push("逾期交货产生的空运差价分摊比例");
  }

  if (hiddenTraps.length === 0) {
    hiddenTraps.push("报价里留了约8%到12%的议价空间，但需要用返单预期换");
    hiddenTraps.push("回避明确写入交期违约与验货标准条款");
  }
  if (keyQuestions.length === 0) {
    keyQuestions.push("阶梯单价与最小起订量底线");
    keyQuestions.push("付费拿样周期与大货抵扣规则");
    keyQuestions.push("第三方验货与尾款支付节点");
  }

  const opening1 = isClaim
    ? `你说${defectRate || "退货率高"}我先不信，出厂前我们都抽检过的`
    : moq
      ? `这款常规${moq}起订，${quotedPrice ? `${quotedPrice}块` : "价格"}真没多少利润了`
      : quotedPrice
        ? `${product}这边报价${quotedPrice}，已经是老客户价格了`
        : `你要谈的${product}咱们可以聊，但你先说说自己公司和大概体量`;

  const opening2 = isClaim
    ? "先把后台退货数据和开箱视频发我看看，别全算我头上"
    : isPatent
      ? "资质方面放心，老客户卖美国一直没事，你先报下需求量吧"
      : targetMoq
        ? `你想${targetMoq}台试单的话线都很难开，后面能保证返单吗`
        : "你这边打算首批拿多少，什么时候要货？";

  const title = `定制：${city}${product.slice(0, 6)}${
    isClaim
      ? "质量索赔"
      : isPatent
        ? "资质博弈"
        : isExclusive
          ? "独家谈判"
          : "议价试单"
  }`;

  const draft: ScenarioDraft = {
    title,
    difficulty,
    category,
    description:
      allUserText.length > 100
        ? `${allUserText.slice(0, 98)}...`
        : allUserText,
    opponentName,
    opponentRole,
    opponentCompany,
    opponentAvatar: surname,
    persona: `${city}${product}工厂${opponentRole}，说话简洁带工厂圈口语习惯，看重真实体量和利润。${
      difficulty === "地狱级"
        ? "态度强硬，防备心极重，不喜欢不报背景就压价或查证的买家。"
        : difficulty === "高压"
          ? "脾气偏急，面对追责或交期问题容易先推诿或拿排产紧施压。"
          : "表面客气但算盘精明，懂得拿成本和排产线试探买家底线。"
    }`,
    dealContext: `用户定制背景：${allUserText}。目标是在不触发对手反感的前提下，逐条核实关键风险并推动可执行条件落地。`,
    hiddenTraps: hiddenTraps.slice(0, 4),
    keyQuestions: keyQuestions.slice(0, 4),
    openingMessages: [opening1, opening2],
    openingIntents: alignOpeningIntents([opening1, opening2], undefined, {
      title,
      hiddenTraps: hiddenTraps.slice(0, 4),
      keyQuestions: keyQuestions.slice(0, 4),
    }),
    initialTrust,
    initialGuard,
    initialConcession,
    initialUrgency,
  };

  return {
    reply:
      userMsgs.length === 1
        ? `按你说的先搭了一版（${difficulty}），预览卡片在下面。可以直接点开始，或者继续跟我说要调高难度、加坑点还是改价格。`
        : "已经按你刚补充的内容更新好了，下面这张预览就是新版。没问题就直接开始，还要微调继续说就行。",
    ready: true,
    missingHints: [],
    scenarioDraft: draft,
    aiMode: "demo",
    modelUsed: "demo-engine",
  };
}

export function demoOpponentTurn(params: {
  scenario: ScenarioSnapshot;
  history: HistoryMessage[];
  userMessage: string;
  currentMetrics: StateMetrics;
  sellerProfile?: SellerProfile;
}): OpponentTurnOutput {
  const { scenario, userMessage, currentMetrics, history } = params;
  const text = userMessage.trim();
  const isShenzhen =
    scenario.title.includes("深圳私模") || scenario.persona.includes("私模");
  const isQuality =
    scenario.title.includes("退货") || scenario.title.includes("索赔");
  const isPreset1688 =
    scenario.title.includes("1688") ||
    scenario.title.includes("淡季") ||
    scenario.category.includes("淡季");

  const hasIdentity =
    /深圳|广州|杭州|宁波|佛山|东莞|义乌|厦门|泉州|公司|团队|店铺|美亚|亚马逊|月销|日出|类目|家居|年/.test(
      text
    );
  const asksPatent = /专利|外观|版权|侵权|pending|证书|认证|UL|FCC|ETL|BQB/i.test(
    text
  );
  const asksFahrenheit = /华氏|摄氏|°F|°C|美规|插头|电压/i.test(text);
  const asksSlot = /几个名额|几家|多少家|独家|控价|最后|保证金/.test(text);
  const asksPriceOrMoq =
    /砍|便宜|降价|低点|底价|300|500|MOQ|起订|试单|折扣|12%|涨价|账期/.test(
      text
    );
  const asksSample = /拿样|样品|寄样|测品|付费|打样|顺丰/.test(text);
  const asksInspection = /验货|AQL|尾款|QC|质检|第三方|交期|违约|逾期/.test(
    text
  );
  const asksEvidence = /数据|后台|截图|视频|照片|180|批次|老化|开关|拆解|BOM/.test(
    text
  );
  const hasCta =
    /？|\?|方便|行不行|能不能|什么时候|今天|顺丰|发我|确认下|怎么看/.test(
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
      replies.push("照片和后台表我刚扫了一眼，确实有几批有问题");
      replies.push("但海运磕碰也不能全算我头上，你打算怎么处理？");
      innerMonologue =
        "糟了，他把批次号和失效视频都拉出来了，上批赶交期省工序的事怕是要兜不住，得先探探他底线，看能不能抵下批货款。";
      dodged.push({
        topic: scenario.keyQuestions[0] || "不良批次原因与质检记录",
        reason: "对方避开了内部物料变动或质检记录的正面回应",
        suggestedFollowUp:
          "海运摔箱不会集中出同一类功能故障。麻烦先查下这批货的物料单和出厂检测记录，另外补货或下批抵扣你给个准话？",
      });
      stage = "bargaining";
    } else {
      dTrust += 2;
      dGuard += 6;
      dConcession += 4;
      dUrgency += 5;
      replies.push("你说退货高我理解你着急，但光嘴上说我也没法交差");
      replies.push("先把不良品开箱视频和亚马逊退货报告导出来发我看看");
      innerMonologue =
        "没看到硬数据之前不能松口认账，先让他去整理证据，顺便拖点时间。";
      dodged.push({
        topic: scenario.keyQuestions[1] || "不良品补偿方案",
        reason: "对方只让补充视频资料，没回怎么补货或抵扣",
        suggestedFollowUp:
          "退货报告和开箱视频我马上打包发你。你先给个原则方案：确认是产品不良的话，是免费补货还是下批尾款直接抵扣？",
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
        replies.push("起订量是公司死规定，这个报价已经压到成本线了");
        replies.push("现在好几家大卖都在问排期，你先说能不能接受起订量吧");
      } else {
        replies.push("资质方面你放心，我们卖美国这么久老客户都没出过事");
        replies.push("你先把公司情况和目标季度单量报一下，合适再往下聊");
      }

      if (asksPatent) {
        dodged.push({
          topic: "美国外观专利状态和认证抬头",
          reason: "对方用老客户没出事带过，没说专利是否仍在申请中以及认证报告抬头",
          suggestedFollowUp:
            "老客户没出事过不了我们内部合规审核。麻烦给个准话：美国外观专利是已经下证还是还在申请中？认证报告抬头是你们公司名下吗？",
        });
      }
      if (asksFahrenheit) {
        dodged.push({
          topic: "华氏度切换支持",
          reason: "对方跳过了摄氏度和华氏度切换问题，没说要不要改程序或另收费",
          suggestedFollowUp:
            "另外美亚买家很在意华氏度显示，主板默认能直接切华氏度吗？如果要改程序，费用和交期怎么算？",
        });
      }
      innerMonologue +=
        (innerMonologue ? " " : "") +
        "他直接问专利和本地化细节，这是懂行的买家。先打太极糊弄过去，反过来逼他先报体量。";
      stage = "probing";
    } else if (asksSlot) {
      dTrust += 2;
      dGuard += 8;
      dConcession += 3;
      dUrgency += 10;
      replies.push("名额肯定紧俏啊，上周刚有两家深圳大卖来看过样");
      replies.push("你真有意向就抓紧锁排期，晚了我也留不住");
      dodged.push({
        topic: "实际已供货店铺数量",
        reason: "对方只强调名额紧俏，没回答已经供了多少家美亚店铺",
        suggestedFollowUp:
          "理解名额紧张，所以我得问清楚：目前实际已经给几家美亚店铺供过这款了？如果有人砸价，合同里有停货约束吗？",
      });
      innerMonologue +=
        (innerMonologue ? " " : "") +
        "嘴上说名额紧，其实已经供了不止一家，先用大卖来看样催一催他。";
      stage = "bargaining";
    } else if (asksSample) {
      dTrust += 10;
      dGuard -= 12;
      dConcession += 10;
      dUrgency += 6;
      replies.push("如果是付费拿样测品倒是好说，两台起寄顺丰到付");
      replies.push("样品先按零售价收，后面大货达标给你全额抵扣");
      innerMonologue +=
        (innerMonologue ? " " : "") +
        "肯花钱拿样测品说明不是白嫖党，先收样品费，把合作线牵起来再说。";
      stage = "bargaining";
    } else {
      dTrust += hasIdentity ? 6 : 1;
      dGuard += hasIdentity ? -4 : 4;
      dConcession += givesReturnPromise ? 8 : 2;
      dUrgency += 3;
      replies.push("嗯，看你确实也在做美亚，不过起订量是老板卡死的底线");
      replies.push("你这季度真能推起来的话，拿到样再细谈含税价和排期吧");
      innerMonologue +=
        (innerMonologue ? " " : "") +
        "态度还算正常，没有乱压价。先守住起订量，看看他下一步是提拿样还是验厂。";
      stage = hasCta ? "bargaining" : "probing";
    }
  } else if (isPreset1688) {
    if (asksInspection && givesReturnPromise) {
      dTrust += 10;
      dGuard -= 8;
      dConcession += 16;
      dUrgency += 12;
      replies.push("有明确的返单计划那好商量，车间最近确实能插个小单");
      replies.push("走第三方AQL 2.5验货合格当天结清尾款也行，具体单价按阶梯走");
      innerMonologue =
        "淡季车间空着也是空着，只要他认阶梯价而且验货标准写清楚，接小批试单保流水挺划算。";
      stage = "closing";
    } else if (asksPriceOrMoq) {
      dTrust += givesReturnPromise ? 6 : -3;
      dGuard += givesReturnPromise ? -5 : 8;
      dConcession += givesReturnPromise ? 10 : 4;
      dUrgency += 6;
      replies.push("哎呀老板，这个价真亏本做不出来，光原材料这月都涨了");
      replies.push("你要真想小批试单，得看你后面旺季能返多少量了");
      dodged.push({
        topic: "第三方验货合格后付尾款",
        reason: "对方只谈价格和返单，避开了验货付款约定",
        suggestedFollowUp:
          "价格咱们按阶梯锁。另外首单尾款按第三方QC AQL 2.5验货合格当天结清，这句能写进合同吗？",
      });
      innerMonologue =
        "其实想接单，但不能一上来就答应降价，先拿原材料涨价探探他的返单量。";
      stage = "bargaining";
    } else {
      dTrust += 6;
      dGuard -= 4;
      dConcession += 6;
      dUrgency += 4;
      replies.push("行，公模彩盒现成的，改个英文标贴很快");
      replies.push("你这边预期首单拿多少、大概什么时候要货？");
      innerMonologue = "听着像认真备货的卖家，先问清他的要货时间。";
      stage = "probing";
    }
  } else {
    const firstTrap = scenario.hiddenTraps[0] || "价格和条款仍有隐藏条件";
    const firstQ = scenario.keyQuestions[0] || "关键交付与合规条款";

    if (aggressiveTone) {
      dTrust -= 10;
      dGuard += 14;
      dConcession -= 6;
      replies.push("咱们有话好好说，这么压着我也没法往下谈");
      replies.push("你要真想合作，先把具体条件和单量列出来吧");
      innerMonologue = "对方语气太冲，先冷一下，别轻易松口暴露底线。";
      stage = "stalled";
    } else if (hasIdentity) {
      dTrust += 10;
      dGuard -= 8;
      dConcession += givesReturnPromise ? 12 : 6;
      dUrgency += 6;
      if (asksPatent || asksInspection || asksSlot || asksEvidence) {
        replies.push("听下来你确实懂行，不过这个细节我们得先看你们后续量");
        replies.push("方便先确认下首批计划和合作节奏吗？合适我再去申请");
        dodged.push({
          topic: firstQ,
          reason: "对方用先看单量为由，暂未正面回答该关键问题",
          suggestedFollowUp: `合作节奏我们可以按季度来定，不过麻烦先给我个准话：${firstQ}具体怎么安排？`,
        });
        innerMonologue = `他问到点子上了。其实我这边还有顾虑（${firstTrap}），先绕一下看看他诚意。`;
        stage = "bargaining";
      } else if (asksSample) {
        dConcession += 8;
        replies.push("先付费拿样测一下没问题，这样大家风险都小");
        replies.push("后面正式单达标的话，样品费我可以帮你去申请抵扣");
        innerMonologue = "愿意付费拿样说明诚意足，可以先把样品流程推进起来。";
        stage = "bargaining";
      } else if (asksPriceOrMoq && givesReturnPromise) {
        dConcession += 12;
        dUrgency += 8;
        replies.push("如果你后面返单计划真能落下来，小批试单我可以帮你想想办法");
        replies.push("但价格得按阶梯算，你先发我一个期望的起订和付款方案");
        innerMonologue = `既然有返单预期，其实可以考虑让一点步（${firstTrap}），先把订单圈住。`;
        stage = "closing";
      } else {
        replies.push("了解，听你这么说应该也是认真做产品的");
        replies.push("核心条件刚才发你了，你这边最卡哪一点直接说吧");
        innerMonologue = "身份清楚，防备可以降低，看看他下一步怎么出招。";
        stage = hasCta ? "bargaining" : "probing";
      }
    } else if (asksPriceOrMoq && !hasIdentity) {
      dTrust -= 6;
      dGuard += 12;
      dConcession -= 4;
      replies.push("上来就压价砍起订，我都还不知道你们公司做什么类目的");
      replies.push("真有意向的话先简单介绍下体量吧，不然没法报实价");
      innerMonologue = `连自己是谁都不交代就砍条件，防着点别把底牌漏了（${firstTrap}）。`;
      stage = "stalled";
    } else if (asksPatent || asksInspection || asksSlot || asksEvidence) {
      dTrust += 2;
      dGuard += 6;
      dUrgency += 4;
      replies.push("这些具体条款等咱们确定要推进了再细对，老客户都没出过问题");
      replies.push("你这边预计首批拿多少、打算什么时候走货？");
      dodged.push({
        topic: firstQ,
        reason: "对方以确定推进后再细对为由，跳过了核心条款确认",
        suggestedFollowUp: `正是因为要决定能不能推进，才得先把${firstQ}问清楚。方便今天给个书面准话吗？`,
      });
      innerMonologue = `他盯得挺紧，先含糊带过（${firstTrap}），试探一下他的真实需求量。`;
      stage = "probing";
    } else {
      dTrust += 4;
      dConcession += 4;
      dUrgency += 4;
      replies.push("行，你说的情况我大概清楚了");
      replies.push("具体条款你还有哪块想确认的，直接发我就行");
      innerMonologue = "节奏还算平稳，再听听他后面的底牌和具体诉求。";
      stage = hasCta ? "bargaining" : "probing";
    }
  }

  if (
    history.length >= 6 &&
    currentMetrics.concession >= 45 &&
    stage === "bargaining"
  ) {
    stage = "closing";
  }

  const trimmedReplies = replies.slice(0, 2);
  const user_intent = inferUserSentenceIntent(text, scenario);
  const seenIntents = new Set<string>();
  const reply_bubbles: OpponentReplyBubble[] = trimmedReplies.map(
    (bubbleText, idx) => {
      const inferred = inferOpponentSentenceIntent(
        bubbleText,
        scenario,
        scenario.hiddenTraps[idx]
      );
      const customNote = idx === 0 ? innerMonologue.trim() : "";
      let latentIntent =
        customNote && inferred.tag === "稳住试探"
          ? customNote
          : inferred.intent;
      if (idx === 0 && customNote && !seenIntents.has(customNote)) {
        const bubble1Inferred = trimmedReplies[1]
          ? inferOpponentSentenceIntent(
              trimmedReplies[1],
              scenario,
              scenario.hiddenTraps[1]
            ).intent
          : "";
        if (customNote !== bubble1Inferred) {
          latentIntent = customNote;
        }
      }
      if (seenIntents.has(latentIntent)) {
        const altTrap =
          scenario.hiddenTraps[idx] || scenario.hiddenTraps[0] || "";
        latentIntent = altTrap
          ? `${inferred.intent}（结合当前局势，核心顾虑在于${altTrap}）`
          : `${inferred.intent}（补充追问你的下一步动作）`;
      }
      seenIntents.add(latentIntent);
      return {
        content: bubbleText,
        intentTag: inferred.tag,
        latentIntent,
      };
    }
  );

  return {
    user_intent,
    reply_bubbles,
    reply_messages: reply_bubbles.map((b) => b.content),
    inner_monologue:
      reply_bubbles.map((b) => b.latentIntent).join(" ") ||
      "先稳住节奏，看对方下一句怎么说。",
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
    /深圳|广州|杭州|宁波|佛山|东莞|义乌|厦门|泉州|团队|公司|美亚|亚马逊|日出|月销|家居|做.*年/.test(
      text
    );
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
    params.scenario?.keyQuestions[0] ||
    (params.scenario?.title.includes("退货")
      ? "不良品是免费补货还是下批货款抵扣"
      : "核心合规项、试单阶梯价和验货付款方式");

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
        text: `老板你好，我们${intro}，这次是诚心找新品合作，不是比价套资料的。理解你们保护方案，方便先帮我确认下${focusTopic}吗？没问题我就先往下推进拿样，你看方便吗？`,
        rationale: "先亮真实身份和拿样诚意，再自然问核心条件，对方更容易接话。",
      },
      {
        style: "直接要准话",
        tag: "催对方回应",
        text: `刚才的条件我记下了，但${focusTopic}我们这边审核必须确认，刚才还没收到准话。我们${intro}，这块定下来我今天就推进拿样或试单，方便回我个确切情况吗？`,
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
}): ReviewReportOutput {
  const { scenario, messages, finalMetrics } = params;
  const userMessages = messages.filter((m) => m.role === "user");
  const opponentMessages = messages.filter((m) => m.role === "opponent");
  const joinedUser = userMessages.map((m) => m.content).join(" ");

  const didEndorse =
    /深圳|广州|宁波|杭州|佛山|东莞|义乌|厦门|泉州|美亚|亚马逊|日出|月销|家居|团队/.test(
      joinedUser
    );
  const didProbe =
    /专利|认证|UL|FCC|华氏|名额|几家|AQL|验货|老化|开关|交期|违约|模具/.test(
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
      score: clamp(
        72 - (overPushed ? 18 : 0) + Math.round(finalMetrics.concession * 0.25),
        35,
        95
      ),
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
          : "对方防备值还是偏高，也要留意对方用名额紧或涨价催你下单。",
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
  const firstUserTurn = userMessages[0]?.turnIndex ?? 1;
  const lastUserTurn = userMessages[userMessages.length - 1]?.turnIndex ?? firstUserTurn;
  const firstTurnOpp =
    opponentMessages.find((m) => m.turnIndex === firstUserTurn) ||
    opponentMessages[0];
  const lastTurnOpp =
    opponentMessages.find((m) => m.turnIndex === lastUserTurn) ||
    opponentMessages[opponentMessages.length - 1];
  const mainKeyQ = scenario.keyQuestions[0] || "核心交付与合规条款";

  const highlights: ReviewMoment[] = [
    {
      turnIndex: firstUserTurn,
      userQuote: firstUser,
      opponentReply:
        firstTurnOpp?.content || "对方还在观望，要求先确认合作背景。",
      innerMonologue:
        firstTurnOpp?.latentIntent ||
        firstTurnOpp?.innerMonologue ||
        "买家切入点比较实在，不像纯来白嫖图纸的，先看他后面怎么谈。",
      analysis: didProbe
        ? "开局直接点出了关键风险项，没有被对方牵着绕圈子。"
        : "表述简短，符合微信聊天习惯，没有写很长的套话。",
      expertRewrite: `你好，我们在深圳做美亚相关类目，这次是认真补新品线。想先跟你核对下${mainKeyQ}，没问题我今天就推进拿样或试单，方便给个准话吗？`,
      suggestedTag: "开场背书",
    },
  ];

  const mistakes: ReviewMoment[] = [
    {
      turnIndex: lastUserTurn,
      userQuote: lastUser,
      opponentReply:
        lastTurnOpp?.content || "起订量是公司死规定，你先报下体量吧。",
      innerMonologue:
        lastTurnOpp?.latentIntent ||
        lastTurnOpp?.innerMonologue ||
        "先用起订量试探他，没摸清体量之前先不透露真实底线。",
      analysis:
        "对方打太极转移话题时，还可以加上具体截止时间和要看的文件凭证，别让对方用口头保证搪塞过去。",
      expertRewrite: `理解你忙，但口头放心过不了我们内部审核。麻烦今天下班前先确认${mainKeyQ}，清楚了我这边马上推进下一步。`,
      suggestedTag: "拉回追问",
    },
  ];

  return {
    overallScore,
    grade: computeGrade(overallScore),
    summary: `这场${scenario.title}共聊了 ${userMessages.length} 轮，总分 ${overallScore}（${computeGrade(overallScore)}级）。${
      didProbe ? "关键风险点已经问到了，" : "隐藏条款还需要继续追问，"
    }结束时对方信任 ${finalMetrics.trust}、防备 ${finalMetrics.guard}、让步 ${finalMetrics.concession}。`,
    dimensions,
    highlights,
    mistakes,
    nextDrillTip:
      "下次可以切到盲测模式，把数值和每句话解码藏起来练一遍，重点看自己能不能先把身份交代清楚，再把对方跳过的题追回来。",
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
  const trimmedNote = note?.trim() || "";
  const contextHint = trimmedNote ? `结合你的备注（${trimmedNote}），` : "";

  const sentenceDecodes: ScreenshotSentenceDecode[] = [
    {
      speaker: "opponent",
      quote: "私模款现在就剩最后一个美亚名额，1000起订95不含税",
      tag: "制造稀缺",
      intent: "用名额只剩一个催你快定排期，同时先把高起订和不含税锚点钉死，压缩你核查资质的时间。",
    },
    {
      speaker: "user",
      quote: trimmedNote
        ? `（背景备注）${trimmedNote}`
        : "这款专利下证了吗？能不能300台先试一单",
      tag: "试探追问",
      intent: "想同时核实风险并压低首单门槛，但如果还没报明公司和销量体量，工厂容易防着你是套资料同行。",
    },
    {
      speaker: "opponent",
      quote: "资质放心，老客户卖美国一直没事，你先报下体量",
      tag: "模糊回避",
      intent: "拿老客户背书避开专利是否下证和认证抬头的正面回答，反过来把球踢给你要体量信息。",
    },
    {
      speaker: "opponent",
      quote: "刚才你问的条件老板这边卡得挺死，起订量真松不了",
      tag: "规则挡箭",
      intent: "把拒绝推给老板和公司规定，测试你是不是着急拿货、愿不愿意先接受高门槛或放弃验货约束。",
    },
  ];

  return {
    situationSummary: `${contextHint}已读取 ${imageCount} 张微信截图。当前对方报出了较高起订量和强硬限价，同时用名额紧张催你表态，对合规证明、认证抬头和实际控价情况没有正面回答。`,
    opponentIntent:
      "试探你的采购体量和急迫程度，防着你是来比价或抄板的同行，希望你在核实专利和试单保障前先定排期。",
    detectedStage: "试探摸底期，对方防备较高",
    riskFlags: [
      "最后一个名额可能是施压话术，实际可能已供多家店铺",
      "专利下证状态和UL、FCC认证还没有正面回复",
      "还没有约定第三方验货合格后再付尾款",
    ],
    sentenceDecodes,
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
      description: `根据 ${imageCount} 张微信截图整理的对话场景。${trimmedNote || "对方态度强硬，强调起订量与限价并回避合规细节。"}`,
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
      openingIntents: [
        {
          tag: "规则挡箭",
          intent: "搬出老板卡死条件，避免直接报底线，同时测试你的急迫程度。",
        },
        {
          tag: "筛选体量",
          intent: "摸清你店铺的真实月销量，判断你值不值得让步，顺便防着同行套价。",
        },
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
