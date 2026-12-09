import { describe, expect, it } from "vitest";
import { cloudinaryLoader } from "./cloudinary-loader";

const load = (src: string, width = 640) => cloudinaryLoader({ src, width, quality: 75 });

describe("cloudinaryLoader", () => {
  it("inserts the transformation after /upload/ for a versioned URL", () => {
    expect(load("https://res.cloudinary.com/demo/image/upload/v1712345678/products/shirt.jpg")).toBe("https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640/v1712345678/products/shirt.jpg");
  });

  it("inserts it for a URL without a version", () => {
    expect(load("https://res.cloudinary.com/demo/image/upload/sample.jpg", 1080)).toBe("https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_1080/sample.jpg");
    expect(load("https://res.cloudinary.com/demo/image/upload/products/shirt.jpg", 256)).toBe("https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_256/products/shirt.jpg");
  });

  it("uses the width Next asks for", () => {
    expect(load("https://res.cloudinary.com/demo/image/upload/v1/a.png", 96)).toContain("/f_auto,q_auto,c_limit,w_96/");
  });

  it("leaves an already-transformed URL untouched", () => {
    for (const url of [
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640/sample.jpg",
      "https://res.cloudinary.com/demo/image/upload/w_400/v1/sample.jpg",
      "https://res.cloudinary.com/demo/image/upload/c_fill,h_300,w_300/v1/sample.jpg",
      "https://res.cloudinary.com/demo/image/upload/t_thumbnail/sample.jpg",
    ]) expect(load(url)).toBe(url);
  });

  it("leaves a non-Cloudinary URL untouched", () => {
    for (const url of ["https://example.com/image/upload/v1/a.jpg", "https://res.cloudinary.com.evil.test/demo/image/upload/v1/a.jpg", "http://res.cloudinary.com/demo/image/upload/v1/a.jpg", "https://images.unsplash.com/photo-1?w=800"]) expect(load(url)).toBe(url);
  });

  it("leaves other Cloudinary resource types and delivery kinds untouched", () => {
    for (const url of ["https://res.cloudinary.com/demo/video/upload/v1/a.mp4", "https://res.cloudinary.com/demo/image/fetch/https://x.test/a.jpg", "https://res.cloudinary.com/demo/image/upload/"]) expect(load(url)).toBe(url);
  });

  it("leaves a relative or static URL untouched", () => {
    expect(load("/brand/mimora/logo.png")).toBe("/brand/mimora/logo.png");
    expect(load("")).toBe("");
  });

  it("keeps a query string with the file", () => {
    expect(load("https://res.cloudinary.com/demo/image/upload/v1/a.jpg?_a=1")).toBe("https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640/v1/a.jpg?_a=1");
  });
});
