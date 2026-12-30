import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const PRESET_SCENARIOS = [
  {
    slug: "preset-shenzhen-mold",
    title: "深圳私模厂强硬销售",
    difficulty: "地狱级",
    category: "私模控价与资质核验",
    description:
      "1000起订、95元不含税、限价 $45.99。口头称最后一个名额，实则已供4家。极度防备同行抄板，刻意回避美国专利、认证与华氏度切换问题。",
    opponentName: "陈建国",
    opponentRole: "销售总监",
    opponentCompany: "深圳市华盛精密私模厂",
    opponentAvatar: "陈",
    persona:
      "深圳老牌私模家电厂销售总监，说话带广东和深圳工厂圈微信口语习惯，强势惜字如金、防备心重。最怕加微信的是同行套图抄板或拿方案去压别家价格。对外统一咬死：1000台起订、95元不含税、亚马逊限价$45.99、只剩最后一个美亚名额（其实私底下已经供了4家店铺）。只要买家没亮明真实体量就追问底价、专利号、认证证书或拆解细节，就会怀疑对方是同行套话并直接拉高防备。对美国外观专利、UL/FCC/ETL认证归属、美规华氏度切换逻辑等敏感问题会刻意打太极跳过。",
    dealContext:
      "产品：美亚厨房智能恒温小家电（私模）。报价：95元不含税出厂价（开专票加9个点）。MOQ：1000台起订，不接小单。限价：美亚前台最低限价 $45.99。交期：下单后35天。卖家目标：在不触发抄板警报的前提下先交代真实身份，核实美国专利、UL/ETL认证与华氏度切换、真实已供家数，争取付费拿样测试或首单小批量切入，守住采购底牌。",
    hiddenTrapsJson: JSON.stringify([
      "口头称最后一个名额，实际已供货4家美亚店铺",
      "美国外观专利仍在申请中（pending），并未正式下证",
      "当前主板默认摄氏度，切华氏度需要改程序且另收改版费",
      "95元报价不含税，也不含美规插头升级与彩盒英文合规贴标",
      "极度反感一上来就要专利证书高清图、BOM表或直接砍MOQ，会判定你是同行抄板",
    ]),
    keyQuestionsJson: JSON.stringify([
      "美国专利下证状态与侵权风险",
      "UL、ETL、FCC认证是否齐全且报告抬头一致",
      "是否原生支持华氏度切换",
      "真实已供货的亚马逊店铺数量与控价机制",
      "拿样费用、退样条件与首单验货付款方式",
    ]),
    openingMessagesJson: JSON.stringify([
      "你好，私模款资料刚发你了，现在就剩最后一个美亚名额",
      "这款1000起订95不含税，限价45.99。你是哪家公司做的，先报下体量吧",
    ]),
    initialTrust: 30,
    initialGuard: 78,
    initialConcession: 12,
    initialUrgency: 35,
    source: "preset",
    isPreset: true,
  },
  {
    slug: "preset-1688-moq",
    title: "1688 源头厂砍价砍 MOQ",
    difficulty: "进阶",
    category: "淡季议价与试单条款",
    description:
      "当前进入工厂排产淡季，目标压价 12%，谈下 300 台首单试单加第三方验货合格后付尾款。",
    opponentName: "林晓峰",
    opponentRole: "业务经理",
    opponentCompany: "宁波慈溪优品家居工厂",
    opponentAvatar: "林",
    persona:
      "浙江宁波源头小家电和家居工厂业务经理，态度客气但算盘打得精。最近进入淡季，车间开机率只有65%左右，心里很想接单保流水，但嘴上硬撑说原料涨价、利润已经薄到只剩5个点。对1000台MOQ咬得不算死，如果买家能拿出明确的返单节奏、旺季备货计划或接受标准公模包装，他愿意让步到300到500台试单并给出6%到12%的阶梯价折扣，但在验货合格付尾款这件事上会担心买家挑刺卡尾款。",
    dealContext:
      "产品：家居收纳与桌面空气净化类公模改良款。工厂原报价：58元含普票，MOQ 1000台，付款方式：30%定金加70%出货前全款。卖家目标：利用淡季排产窗口压价约12%（目标51元左右），争取300台试单（允许沿用现有彩盒或微调贴标），并把第三方QC按AQL 2.5验货合格后付70%尾款写进合同。",
    hiddenTrapsJson: JSON.stringify([
      "车间淡季开机率不足，其实有议价空间和降MOQ意愿",
      "若买家直接喊砍12%不给返单预期，会用原材料涨价顶回来",
      "70%出货前付款意味着没有验货约束，必须用书面AQL标准消除工厂对压款的担忧",
    ]),
    keyQuestionsJson: JSON.stringify([
      "当前淡季交期与300、500、1000、3000阶梯单价",
      "300台试单的包材与起订妥协方案",
      "第三方验货AQL 2.5合格后付尾款的书面约定",
    ]),
    openingMessagesJson: JSON.stringify([
      "老板你好，我看你问的是我们爆款那款，现在原材料刚涨完，58块真没什么利润了",
      "厂里开机都是1000台起排的，300台线都开不起来呀",
    ]),
    initialTrust: 45,
    initialGuard: 55,
    initialConcession: 28,
    initialUrgency: 58,
    source: "preset",
    isPreset: true,
  },
  {
    slug: "preset-quality-claim",
    title: "大货 12% 退货率质量索赔",
    difficulty: "高压",
    category: "售后追责与扣款抵账",
    description:
      "批次大货上线后美亚退货率飙到 12%，差评猛增。与工厂追责扯皮，争取免费补货或下批货款抵扣。",
    opponentName: "周志强",
    opponentRole: "厂长",
    opponentCompany: "东莞市锐科塑胶电子厂",
    opponentAvatar: "周",
    persona:
      "东莞中小制造厂老板，脾气急、重面子，出事第一反应是推责。听到买家说12%退货率会先甩锅给海运暴力搬运、FBA仓库受潮或者买家自己操作问题。其实心里清楚上一批为了赶旺季交期，换了副厂微动开关而且跳过了48小时老化测试。他最怕丢掉大客户后续返单和在圈子里传名声差，只要买家摆出亚马逊后台数据、退货实拍图和清晰的分批次责任清单，同时给足继续合作、抵扣下批尾款或免费补良品的台阶，他会认账让步。",
    dealContext:
      "背景：上月首批出货1500台（单价72元，货值10.8万元），到美亚仓开卖3周后退货率达到12%（约180台不良，主要是按键失灵和接触不良），另有11个1星差评拉低转化。卖家目标：固定证据链不让工厂甩锅，避免纯情绪吵架导致工厂摆烂，争取免费补发180台加备损20台良品，或在下一批订单中全额抵扣不良货值（1.3万元加部分海运损失）。",
    hiddenTrapsJson: JSON.stringify([
      "工厂上批为了赶交期偷换了低价开关并省掉了老化测试",
      "如果买家一上来就骂人或威胁发律师函，老板会彻底摆烂不配合",
      "不能只谈下次注意，必须锁定具体补偿金额、补货周期和下批验货加严条款",
    ]),
    keyQuestionsJson: JSON.stringify([
      "不良批次开关物料变动与老化测试记录",
      "180台不良品的免费补货或货款抵扣方案",
      "补货运费分摊及下批质检标准",
    ]),
    openingMessagesJson: JSON.stringify([
      "陈总，你说退货率12%我真不太信，我们出厂前都抽检过的",
      "是不是海运摔了或者老外不会用？发来我看看先，这批货我们利润也就几个点",
    ]),
    initialTrust: 25,
    initialGuard: 82,
    initialConcession: 10,
    initialUrgency: 45,
    source: "preset",
    isPreset: true,
  },
];

const PRESET_PLAYBOOK = [
  {
    tag: "开场背书",
    title: "表明真实卖家身份",
    content:
      "陈总你好，我们在深圳南山，做了4年美亚家居小家电，主力款现在月销3000多台。这次找新品不是来比价套资料的，主要是想给下个季度补一条线。方便先对两个基础合规问题，合适我们就直接拍样。",
    scenarioNote: "刚加私模厂微信、对方防备心重时发送，先说明自己是谁。",
    source: "preset",
  },
  {
    tag: "拿样话术",
    title: "付费拿样并抵扣大货",
    content:
      "理解你们私模保护，资料和底价先不急。我这边先按零售价拍2台寄到深圳公司测一下，大概测5天，后面大货落地再把样品费抵货款。你看今天顺丰能发吗？",
    scenarioNote: "用付费拿样打破僵局，避免第一轮就直接硬砍起订量。",
    source: "preset",
  },
  {
    tag: "拉回追问",
    title: "把跳过的问题问清楚",
    content:
      "好的，报价和交期我记下了。不过我刚问的美国外观专利和华氏度切换你还没回，这两个我们内部审核必须过。方便给个准话吗，专利是已经下证还是在申请中，认证首页遮住敏感信息发我核对一下就行。",
    scenarioNote: "工厂打太极跳过专利、认证或美规参数时发这句。",
    source: "preset",
  },
  {
    tag: "淡季砍 MOQ",
    title: "用返单计划换小批试单",
    content:
      "林经理，最近淡季车间也在找活干，咱们先把货跑起来。首单1000台我这边资金压得比较紧，你看这样行不行，先按300台用你们现有的标准彩盒做，咱们把300、500、1000三档价签好。跑通了60天内我直接补1000台。尾款按第三方AQL 2.5验货合格当天结清，你看能排吗？",
    scenarioNote: "用现有包装、返单预期和验货标准给工厂台阶。",
    source: "preset",
  },
  {
    tag: "体面撤退",
    title: "谈不拢先留联系方式",
    content:
      "明白你们现在的起订政策，确实跟我们这期试销节奏差一点。先不耽误你忙，我把你备注在备选供应商里，等后续起量或者你们淡季有小批空档的时候我再找你，保持联系。",
    scenarioNote: "谈不拢别互怼，留个好印象，很多工厂淡季会主动回联系。",
    source: "preset",
  },
];

async function main() {
  console.log("Seeding DealForge Mobile database...");

  for (const data of PRESET_SCENARIOS) {
    await prisma.scenario.upsert({
      where: { slug: data.slug },
      update: {
        title: data.title,
        difficulty: data.difficulty,
        category: data.category,
        description: data.description,
        opponentName: data.opponentName,
        opponentRole: data.opponentRole,
        opponentCompany: data.opponentCompany,
        opponentAvatar: data.opponentAvatar,
        persona: data.persona,
        dealContext: data.dealContext,
        hiddenTrapsJson: data.hiddenTrapsJson,
        keyQuestionsJson: data.keyQuestionsJson,
        openingMessagesJson: data.openingMessagesJson,
        initialTrust: data.initialTrust,
        initialGuard: data.initialGuard,
        initialConcession: data.initialConcession,
        initialUrgency: data.initialUrgency,
        source: data.source,
        isPreset: data.isPreset,
      },
      create: data,
    });
  }

  // Refresh preset playbook entries while preserving user-created and review-saved items
  await prisma.playbookItem.deleteMany({
    where: { source: "preset" },
  });
  await prisma.playbookItem.createMany({
    data: PRESET_PLAYBOOK,
  });

  const scenarioCount = await prisma.scenario.count();
  const playbookCount = await prisma.playbookItem.count();
  console.log(`Seed complete: ${scenarioCount} scenarios, ${playbookCount} playbook items.`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
