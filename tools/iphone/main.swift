// A page on the whole screen of an iPhone, as an app added to the Home Screen has it, with the phone's keyboard: for tools/iphone-look.mjs, which
// builds it. What to do is in the page's script; from here it gets the finger on a field and the keyboard only.
import UIKit
import WebKit

// The keyboard comes for a field the page focuses by itself, as for one tapped: WebKit keeps the two apart, and a script has no finger.
func keyboardForAnyFocus(){
  let sel = sel_getUid("_elementDidFocus:userIsInteracting:blurPreviousNode:activityStateChanges:userObject:")
  guard let cls = NSClassFromString("WKContentView"), let m = class_getInstanceMethod(cls, sel) else { return print("this WebKit focuses in another way: no keyboard") }
  typealias Focus = @convention(c) (AnyObject, Selector, UnsafeRawPointer, Bool, Bool, UInt, AnyObject?) -> Void
  let original = unsafeBitCast(method_getImplementation(m), to: Focus.self)
  let tapped: @convention(block) (AnyObject, UnsafeRawPointer, Bool, Bool, UInt, AnyObject?) -> Void = { view, element, _, blur, changes, object in original(view, sel, element, true, blur, changes, object) }
  method_setImplementation(m, imp_implementationWithBlock(tapped))
}

final class Page: UIViewController, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
  var web: WKWebView!
  override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
  override func viewDidLoad(){
    super.viewDidLoad()
    let config = WKWebViewConfiguration()
    config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "phone")
    web = WKWebView(frame: view.bounds, configuration: config)
    web.autoresizingMask = [.flexibleWidth, .flexibleHeight]; web.navigationDelegate = self; web.scrollView.contentInsetAdjustmentBehavior = .never
    view.addSubview(web)
    web.load(URLRequest(url: URL(string: ProcessInfo.processInfo.environment["PAGE"]!)!))
  }
  func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error){ print("the page did not open: \(e)"); exit(1) }
  // focus("#field") and type("…") in the page's script (tools/lib/look.js). A field focused from here counts as tapped: the keyboard comes, which for the
  // page's own focus() does not. Each letter is written as the keyboard gives it.
  @MainActor func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) async -> (Any?, String?) {
    if let ask = m.body as? [String: String], let field = ask["focus"] {
      do { _ = try await web.callAsyncJavaScript("document.querySelector(field).focus()", arguments: ["field": field], in: nil, contentWorld: .page); return (true, nil) } catch { return (nil, "\(error)") }
    }
    // fingers("down", [x, y], …): the page's own points are the window's, which it fills.
    // Steps one after the other, [ms to wait before it, phase, points]: in the time a hand takes, which the page could not keep.
    if let ask = m.body as? [String: Any], let steps = ask["fingers"] as? [[Any]] {
      var next = ProcessInfo.processInfo.systemUptime
      for step in steps {
        next += (step[0] as? Double ?? 0) / 1000
        let left = next - ProcessInfo.processInfo.systemUptime
        if left > 0 { try? await Task.sleep(nanoseconds: UInt64(left * 1e9)) }
        if let wrong = fingers(step[1] as? String ?? "", (step[2] as? [[Double]] ?? []).map { NSValue(cgPoint: CGPoint(x: $0[0], y: $0[1])) }, view.window!) { return (nil, wrong) }
      }
      return (true, nil)
    }
    if let ask = m.body as? [String: String], ask["shown"] != nil {
      let of = { (s: UIScrollView) in [s.contentOffset.x, s.contentOffset.y, s.bounds.width, s.bounds.height] }
      return (["page": of(web.scrollView), "boxes": boxes(web.scrollView).map(of)], nil)
    }
    guard let ask = m.body as? [String: String], let text = ask["type"], let keys = web.scrollView.subviews.first(where: { String(describing: type(of: $0)) == "WKContentView" }) as? UIKeyInput else { return (nil, "nothing to write in") }
    for letter in text { keys.insertText(String(letter)); try? await Task.sleep(nanoseconds: 80_000_000) }
    return (true, nil)
  }
}

// What scrolls inside the page, as the screen has it: WebKit gives each such box a view of its own, and the two may come apart.
func boxes(_ view: UIView) -> [UIScrollView] { view.subviews.flatMap { v in ((v as? UIScrollView).map { [$0] } ?? []) + boxes(v) } }

final class Delegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    keyboardForAnyFocus()
    window = UIWindow(frame: UIScreen.main.bounds); window!.rootViewController = Page(); window!.makeKeyAndVisible()
    return true
  }
}
setlinebuf(stdout)
UIApplicationMain(CommandLine.argc, CommandLine.unsafeArgv, nil, NSStringFromClass(Delegate.self))
