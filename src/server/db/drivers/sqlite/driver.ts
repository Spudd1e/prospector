import type {
  IngotRepository,
  LinkRepository,
  NuggetRepository,
  SearchRepository,
  ShaftRepository,
  StorageRepository,
  TrashRepository,
  VeinRepository,
} from "../../repository";
import { SqliteNuggetRepo } from "./nugget";
import { SqliteShaftRepo } from "./shaft";
import { SqliteVeinRepo } from "./vein";
import { SqliteTrashRepo } from "./trash";
import { SqliteIngotRepo } from "./ingot";
import { sqliteSearchRepo } from "./search";
import { SqliteLinkRepo } from "./links";

export class SqliteDriver implements StorageRepository {
  nuggets: NuggetRepository;
  veins: VeinRepository;
  shafts: ShaftRepository;
  ingots: IngotRepository;
  links: LinkRepository;
  trash: TrashRepository;
  search: SearchRepository;
  constructor() {
    this.nuggets = new SqliteNuggetRepo();
    this.veins = new SqliteVeinRepo();
    this.shafts = new SqliteShaftRepo();
    this.ingots = new SqliteIngotRepo();
    this.links = new SqliteLinkRepo();
    this.trash = new SqliteTrashRepo();
    this.search = sqliteSearchRepo();
  }
}
