// build/main.ts のプラグインが、ビルドのときに中身を作るモジュール。
declare module "virtual:profile" {
  const profile: import("../portfolio/models").Profile;
  export default profile;
}
