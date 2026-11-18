import { microcmsClient } from "@/lib/microcms";
import type { Companion, CompanionProfile } from "@/data/companions";

type MicroCMSImage = {
  url: string;
  height: number;
  width: number;
};

type MicroCMSFile = {
  url: string;
  fileSize: number;
};

type MicroCMSCompanion = {
  id: string;
  name: string;
  age: number;
  location: string;
  is_available: boolean;
  homepage_order?: number;
  image: MicroCMSImage;
  gallery?: MicroCMSImage[];
  profile_video?: MicroCMSFile;
  video_thumbnail?: MicroCMSImage;
  introduction?: string;
  height?: string;
  languages?: string;
  interests?: string;
  personality?: string;
  services?: string;
};

type MicroCMSCompanionList = {
  contents: MicroCMSCompanion[];
};

// Chromium cannot decode HEIC and the Vercel image optimizer passes it through
// unconverted, so ask the microCMS image API for JPEG output instead.
function toBrowserSafeImageUrl(url: string): string {
  try {
    const parsed = new URL(url);

    if (
      parsed.hostname !== "images.microcms-assets.io" ||
      !/\.heic$/i.test(parsed.pathname) ||
      parsed.searchParams.has("fm")
    ) {
      return url;
    }

    parsed.searchParams.set("fm", "jpg");
    return parsed.toString();
  } catch {
    return url;
  }
}

function mapCompanion(companion: MicroCMSCompanion): Companion {
  return {
    id: companion.id,
    name: companion.name,
    age: companion.age,
    image: toBrowserSafeImageUrl(companion.image.url),
    available: companion.is_available,
    area: companion.location,
    ...(typeof companion.homepage_order === "number" &&
    Number.isFinite(companion.homepage_order)
      ? { homepage_order: companion.homepage_order }
      : {}),
  };
}

function extractGalleryUrls(gallery: MicroCMSCompanion["gallery"]): string[] {
  if (!gallery || !Array.isArray(gallery)) {
    return [];
  }

  return gallery
    .map((item) => {
      if (typeof item === "string") {
        return item;
      }

      if (item && typeof item === "object" && "url" in item && item.url) {
        return item.url;
      }

      return null;
    })
    .filter((url): url is string => Boolean(url))
    .map(toBrowserSafeImageUrl);
}

function extractHttpsUrl(file: { url: string } | undefined): string | undefined {
  if (!file || typeof file.url !== "string") {
    return undefined;
  }

  try {
    return new URL(file.url).protocol === "https:" ? file.url : undefined;
  } catch {
    return undefined;
  }
}

function mapCompanionProfile(companion: MicroCMSCompanion): CompanionProfile {
  const galleryImages = extractGalleryUrls(companion.gallery);
  const profileVideo = extractHttpsUrl(companion.profile_video);
  const thumbnailUrl = extractHttpsUrl(companion.video_thumbnail);
  const videoThumbnail = thumbnailUrl ? toBrowserSafeImageUrl(thumbnailUrl) : undefined;

  return {
    ...mapCompanion(companion),
    gallery: galleryImages,
    ...(profileVideo ? { profileVideo } : {}),
    ...(videoThumbnail ? { videoThumbnail } : {}),
    introduction: companion.introduction,
    height: companion.height,
    languages: companion.languages,
    interests: companion.interests,
    personality: companion.personality,
    services: companion.services,
  };
}

export async function getFeaturedCompanions(): Promise<Companion[]> {
  const data = await microcmsClient.get<MicroCMSCompanionList>({
    endpoint: "companions",
    queries: { limit: 100 },
  });

  return data.contents.map(mapCompanion);
}

export async function getCompanionById(id: string): Promise<CompanionProfile | null> {
  try {
    const companion = await microcmsClient.get<MicroCMSCompanion>({
      endpoint: "companions",
      contentId: id,
      queries: {
        fields:
          "id,name,age,location,is_available,image,gallery,profile_video,video_thumbnail,introduction,height,languages,interests,personality,services",
      },
    });

    console.log("Gallery Data (raw):", companion.gallery);

    const profile = mapCompanionProfile(companion);
    console.log("Gallery Data (mapped):", profile.gallery);

    return profile;
  } catch {
    return null;
  }
}

export async function getCompanionIds(): Promise<string[]> {
  const data = await microcmsClient.get<MicroCMSCompanionList>({
    endpoint: "companions",
    queries: { fields: "id", limit: 100 },
  });

  return data.contents.map((companion) => companion.id);
}
