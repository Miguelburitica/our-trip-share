import { describe, expect, it } from "vitest";
import { DomainError } from "@/shared-kernel/errors";
import { SeatId, TripId } from "@/shared-kernel/ids";
import { Album, parseAlbumUrl } from "./album";

const base = { tripId: TripId("t1"), addedBy: SeatId("leo"), now: new Date("2026-11-30T12:00:00Z"), existing: [] as Album[] };

describe("Shared album links", () => {
  it("recognizes the usual services, with or without https", () => {
    expect(parseAlbumUrl("https://photos.app.goo.gl/AbC123").provider).toBe("google");
    expect(parseAlbumUrl("photos.google.com/share/AF1Qip").provider).toBe("google");
    expect(parseAlbumUrl("https://www.icloud.com/sharedalbum/#B0aG").provider).toBe("icloud");
    expect(parseAlbumUrl("https://www.amazon.com/photos/share/xyz").provider).toBe("amazon");
    expect(parseAlbumUrl("https://www.dropbox.com/scl/fo/abc").provider).toBe("dropbox");
    expect(parseAlbumUrl("https://1drv.ms/a/s!abc").provider).toBe("onedrive");
    expect(parseAlbumUrl("https://flic.kr/s/aHB").provider).toBe("flickr");
    expect(parseAlbumUrl("https://lightroom.adobe.com/shares/abc").provider).toBe("lightroom");
    expect(parseAlbumUrl("https://mi-nube.example.com/album").provider).toBe("other");
    expect(parseAlbumUrl("photos.app.goo.gl/AbC123").url).toBe("https://photos.app.goo.gl/AbC123");
  });

  it("rejects what isn't a safe link", () => {
    for (const bad of ["", "hola", "http://photos.app.goo.gl/x", "javascript:alert(1)", "ftp://x.com/a"]) {
      expect(() => parseAlbumUrl(bad)).toThrow(DomainError);
    }
  });

  it("names it by its label or its service, refuses duplicates and too many", () => {
    const a = Album.add({ ...base, id: "a1", url: "https://photos.app.goo.gl/AbC123" });
    expect(a.name).toBe("Google Fotos");
    expect(Album.add({ ...base, id: "a2", url: "https://www.dropbox.com/x", label: "  Fotos del barco " }).name).toBe("Fotos del barco");
    expect(() => Album.add({ ...base, id: "a3", url: "photos.app.goo.gl/AbC123", existing: [a] })).toThrow("Ese álbum ya está en el viaje");
    const ten = Array.from({ length: 10 }, (_, i) => Album.add({ ...base, id: `x${i}`, url: `https://x.com/${i}` }));
    expect(() => Album.add({ ...base, id: "a4", url: "https://y.com", existing: ten })).toThrow("hasta 10");
  });

  it("can be removed by whoever added it or an organizer", () => {
    const a = Album.add({ ...base, id: "a1", url: "https://photos.app.goo.gl/AbC123" });
    expect(() => a.assertRemovableBy({ seatId: SeatId("leo"), isAdmin: false })).not.toThrow();
    expect(() => a.assertRemovableBy({ seatId: SeatId("ana"), isAdmin: true })).not.toThrow();
    expect(() => a.assertRemovableBy({ seatId: SeatId("juli"), isAdmin: false })).toThrow(DomainError);
  });
});
