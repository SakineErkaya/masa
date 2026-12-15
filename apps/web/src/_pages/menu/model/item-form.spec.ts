import { describe, expect, it } from "vitest";
import { emptyItemForm, itemToForm, toItemInput } from "./item-form";

const categoryId = "6f1c1f8e-3b0a-4a39-9a51-6d3f0f2b7c11";

describe("toItemInput", () => {
  it("turns the typed price into integer kuruş", () => {
    const result = toItemInput({ ...emptyItemForm(categoryId), name: "Lezzet burger", price: "349,90" });
    expect(result).toMatchObject({ ok: true, input: { priceKurus: 34990, description: null, vatRate: 10 } });
  });

  it("rejects a price it cannot read, on the price field", () => {
    const result = toItemInput({ ...emptyItemForm(categoryId), name: "Ayran", price: "on beş" });
    expect(result).toEqual({ ok: false, errors: { priceKurus: ["Fiyatı 149,90 gibi yazın"] } });
  });

  it("reports an empty name and an unreadable price together", () => {
    const result = toItemInput(emptyItemForm(categoryId));
    expect(result).toEqual({ ok: false, errors: { name: ["Ad girin"], priceKurus: ["Fiyatı 149,90 gibi yazın"] } });
  });

  it("reports schema errors per field", () => {
    const result = toItemInput({ ...emptyItemForm(categoryId), name: "   ", price: "10" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.name).toEqual(["Ad girin"]);
  });

  it("round-trips an existing item without changing its price", () => {
    const form = itemToForm({
      id: "0e3b9f3a-5a43-4f8a-8a64-1f6f5d1a9b22",
      categoryId,
      name: "Bira",
      description: null,
      priceKurus: 22000,
      vatRate: 20,
      station: "BAR",
      allergens: ["GLUTEN"],
      isAvailable: true,
      position: 0,
      imageUrl: null,
    });
    expect(form.price).toBe("220,00");
    expect(toItemInput(form)).toMatchObject({ ok: true, input: { priceKurus: 22000, allergens: ["GLUTEN"] } });
  });
});
