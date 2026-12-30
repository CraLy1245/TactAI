import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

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

  // Remove any legacy preset scenarios so users start with random or chat-customized scenarios
  await prisma.scenario.deleteMany({
    where: { isPreset: true },
  });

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
