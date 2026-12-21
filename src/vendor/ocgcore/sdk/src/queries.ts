import { BufferReader } from "./internal/buffer";
import { isInfoLocationEmpty, parseInfoLocation } from "./messages";
import {
  OcgAttribute,
  OcgDuelMode,
  OcgLocation,
  OcgPosition,
  OcgQueryFlags,
  OcgRace,
} from "./type_core";
import { OcgCardQueryInfo, OcgFieldPlayer, OcgFieldState } from "./types";

/** Decode the pinned core's uint16-size / uint32-flag query records.
 * Sizes include the flag, not the size word. Parse each record in a bounded
 * reader so a malformed count/size cannot consume the following card or field.
 */
export function readQuery(reader: BufferReader) {
  // OCG_DuelQuery returns a zero-byte buffer for an unoccupied location.
  if (reader.avail === 0) return null;
  const result: Partial<OcgCardQueryInfo> = {};
  const seen = new Set<number>();
  while (reader.avail > 0) {
    const size = reader.u16();
    if (size === 0) {
      if (seen.size) throw new Error("OCG_QUERY_EMPTY_AFTER_FIELDS");
      return null;
    }
    if (size < 4) throw new Error("OCG_QUERY_INVALID_RECORD_SIZE");
    const record = reader.sub(size);
    const flag = record.u32();
    if (seen.has(flag)) throw new Error("OCG_QUERY_DUPLICATE_FLAG");
    seen.add(flag);
    if (flag === 0x80000000) {
      if (record.avail !== 0) throw new Error("OCG_QUERY_INVALID_END_SIZE");
      return result;
    }
    function exact(length: number) {
      if (record.avail !== length) throw new Error("OCG_QUERY_INVALID_PAYLOAD_SIZE");
    }
    function unsigned() { exact(4); return record.u32(); }
    function signed() { exact(4); return record.i32(); }
    function bit() {
      exact(1);
      const value = record.u8();
      if (value > 1) throw new Error("OCG_QUERY_INVALID_BOOLEAN");
      return value === 1;
    }
    function entries(width: number) {
      if (record.avail < 4) throw new Error("OCG_QUERY_MISSING_ARRAY_COUNT");
      const count = record.u32();
      if (record.avail !== count * width) throw new Error("OCG_QUERY_INVALID_ARRAY_SIZE");
      return count;
    }
    switch (flag) {
      case OcgQueryFlags.CODE: result.code = unsigned(); break;
      case OcgQueryFlags.POSITION: result.position = unsigned() as OcgPosition; break;
      case OcgQueryFlags.ALIAS: result.alias = unsigned(); break;
      case OcgQueryFlags.TYPE: result.type = unsigned() as NonNullable<OcgCardQueryInfo["type"]>; break;
      case OcgQueryFlags.LEVEL: result.level = unsigned(); break;
      case OcgQueryFlags.RANK: result.rank = unsigned(); break;
      case OcgQueryFlags.ATTRIBUTE: result.attribute = unsigned() as OcgAttribute; break;
      case OcgQueryFlags.RACE: exact(8); result.race = record.u64() as OcgRace; break;
      case OcgQueryFlags.ATTACK: result.attack = signed(); break;
      case OcgQueryFlags.DEFENSE: result.defense = signed(); break;
      case OcgQueryFlags.BASE_ATTACK: result.baseAttack = signed(); break;
      case OcgQueryFlags.BASE_DEFENSE: result.baseDefense = signed(); break;
      case OcgQueryFlags.REASON: result.reason = unsigned(); break;
      case OcgQueryFlags.COVER: result.cover = unsigned(); break;
      case OcgQueryFlags.REASON_CARD:
      case OcgQueryFlags.EQUIP_CARD: {
        exact(10);
        const card = parseInfoLocation(record);
        // Explicit null distinguishes a queried empty reference from an
        // unrequested reference, including after an equip/target is removed.
        result[flag === OcgQueryFlags.REASON_CARD ? "reasonCard" : "equipCard"] =
          isInfoLocationEmpty(card) ? null : card;
        break;
      }
      case OcgQueryFlags.TARGET_CARD: {
        const count = entries(10);
        result.targetCards = [];
        for (let i = 0; i < count; i++) {
          const card = parseInfoLocation(record);
          if (isInfoLocationEmpty(card)) throw new Error("OCG_QUERY_EMPTY_TARGET");
          result.targetCards.push(card);
        }
        break;
      }
      case OcgQueryFlags.OVERLAY_CARD: {
        const count = entries(4);
        result.overlayCards = Array.from({ length: count }, () => record.u32());
        break;
      }
      case OcgQueryFlags.COUNTERS: {
        const count = entries(4);
        result.counters = {};
        for (let i = 0; i < count; i++) {
          // Native card.cpp packs kind in the low 16 bits, total in high 16.
          const kind = record.u16();
          const amount = record.u16();
          if (Object.prototype.hasOwnProperty.call(result.counters, kind))
            throw new Error("OCG_QUERY_DUPLICATE_COUNTER");
          result.counters[kind] = amount;
        }
        break;
      }
      case OcgQueryFlags.OWNER: {
        exact(1); result.owner = record.u8();
        if (result.owner > 1) throw new Error("OCG_QUERY_INVALID_OWNER");
        break;
      }
      case OcgQueryFlags.STATUS: result.status = unsigned(); break;
      case OcgQueryFlags.IS_PUBLIC: result.isPublic = bit(); break;
      case OcgQueryFlags.LSCALE: result.leftScale = unsigned(); break;
      case OcgQueryFlags.RSCALE: result.rightScale = unsigned(); break;
      case OcgQueryFlags.IS_HIDDEN: result.isHidden = bit(); break;
      case OcgQueryFlags.LINK:
        exact(8);
        result.link = { rating: record.u32(), marker: record.u32() };
        break;
      default: throw new Error("OCG_QUERY_UNKNOWN_FLAG_" + flag.toString(16));
    }
    if (record.avail !== 0) throw new Error("OCG_QUERY_UNCONSUMED_PAYLOAD");
  }
  throw new Error("OCG_QUERY_MISSING_END");
}

export function readQueryLocation(reader: BufferReader) {
  const size = reader.u32();
  if (size !== reader.avail) throw new Error("OCG_QUERY_LOCATION_SIZE_MISMATCH");
  const payload = reader.sub(size);
  const cards: (Partial<OcgCardQueryInfo> | null)[] = [];
  while (payload.avail > 0) cards.push(readQuery(payload));
  return cards;
}

export function readField(reader: BufferReader): OcgFieldState {
  return {
    flags: BigInt(reader.u32()) as OcgDuelMode,
    players: Array.from(
      { length: 2 },
      () =>
        ({
          lp: reader.u32(),
          monsters: Array.from({ length: 7 }, () =>
            reader.u8() != 0
              ? {
                  position: reader.u8(),
                  materials: reader.u32(),
                }
              : null,
          ) as OcgFieldPlayer["monsters"],
          spells: Array.from({ length: 8 }, () =>
            reader.u8() != 0
              ? {
                  position: reader.u8(),
                  materials: reader.u32(),
                }
              : null,
          ) as OcgFieldPlayer["spells"],
          deck_size: reader.u32(),
          hand_size: reader.u32(),
          grave_size: reader.u32(),
          banish_size: reader.u32(),
          extra_size: reader.u32(),
          extra_faceup_count: reader.u32(),
        }) as OcgFieldPlayer,
    ) as [OcgFieldPlayer, OcgFieldPlayer],
    chain: Array.from({ length: reader.u32() }, () => ({
      code: reader.u32(),
      ...parseInfoLocation(reader),
      triggering_controller: reader.u8() as 0 | 1,
      triggering_location: reader.u8() as OcgLocation,
      triggering_sequence: reader.u32(),
      description: reader.u64(),
    })),
  };
}
