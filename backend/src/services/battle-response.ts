import { starterCode } from "./execution/driver.service.js";

export function sanitizeBattle(battle: any) {
  if (!battle) return battle;
  const { invitedUserId: _invite, ...publicBattle } = battle;

  // CRITICAL REQUIREMENT: Do not reveal question / starter code while waiting for opponent
  if (battle.status === "WAITING" || battle.status === "CANCELLED") {
    const { problem: _, problemId: __, ...waitingBattle } = publicBattle;
    return {
      ...waitingBattle,
      problem: null,
    };
  }

  if (battle.problem) {
    const { driverCode: _, hiddenMain: __, ...safeProblem } = battle.problem;
    return {
      ...publicBattle,
      problem: {
        ...safeProblem,
        editorial: undefined,
        testCases: safeProblem.testCases?.filter((testCase: { isHidden: boolean }) => !testCase.isHidden),
        starterCode: starterCode(safeProblem.starterCode),
      },
    };
  }
  return publicBattle;
}

