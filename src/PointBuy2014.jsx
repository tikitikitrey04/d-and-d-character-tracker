import { pointBuyCosts } from "../shared/point-buy.mjs";
import React from "react";
import { abilities, modifier, signed } from "../shared/character.mjs";
import { pointBuy2014 } from "../shared/legacy2014.mjs";
import NumberInput from "./NumberInput.jsx";
export default function PointBuy2014({
  scores,
  onScores,
  boostChoices,
  onBoostChoices,
}) {
  const bonuses = Array.from({ length: 6 }, (_, i) => boostChoices[i] || 0);
  let result;
  try {
    result = pointBuy2014(scores, bonuses);
  } catch {
    result = {
      remaining:
        27 -
        scores.reduce(
          (n, s) =>
            n +
            ({ 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 }[s] || 0),
          0,
        ),
      final: scores.map((n, i) => n + bonuses[i]),
    };
  }
  return (
    <section className="point-buy">
      <h3>2014 · 27-point buy</h3>
      <p className="helper">
        Buy base scores from 8–15. Enter the racial ability increases from your
        selected race or lineage; backgrounds do not grant ability increases in
        2014. Variant and optional racial increases can be entered here.
      </p>
      <p>
        <a
          href="https://dnd5e.wikidot.com/lineage"
          target="_blank"
          rel="noreferrer"
        >
          Check racial ability increases on the 2014 wiki ↗
        </a>
      </p>
      <p role="status">{result.remaining} points remaining</p>
      <div className="form-grid">
        {abilities.map((ability, i) => (
          <div className="field" key={ability}>
            <label>
              {ability} base
              <NumberInput
                aria-label={`${ability} base`}
                value={scores[i]}
                min={8}
                max={15}
                onChange={(e) =>
                  onScores(
                    scores.map((n, j) =>
                      j === i
                        ? Math.max(
                            8,
                            Math.min(
                              Math.max(
                                ...Object.keys(pointBuyCosts)
                                  .map(Number)
                                  .filter(
                                    (n) =>
                                      n >= 8 &&
                                      pointBuyCosts[n] <=
                                        result.remaining +
                                          pointBuyCosts[scores[i]],
                                  ),
                              ),
                              Number(e.target.value),
                            ),
                          )
                        : n,
                    ),
                  )
                }
              />
            </label>
            <label>
              Racial increase
              <NumberInput
                aria-label={`${ability} racial increase`}
                value={bonuses[i]}
                min={0}
                max={2}
                onChange={(e) =>
                  onBoostChoices(
                    bonuses.map((n, j) =>
                      j === i
                        ? Math.max(0, Math.min(2, Number(e.target.value)))
                        : n,
                    ),
                  )
                }
              />
            </label>
            <span>
              {result.final[i]} ({signed(modifier(result.final[i]))})
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
