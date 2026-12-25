// Use macOS network settings for the local preview. No redirects or persisted cookies.
import Foundation
final class Direct: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
let data = FileHandle.standardInput.readDataToEndOfFile()
struct Input: Decodable { let url: URL; let headers: [String:String]; let body: String }
let input = try JSONDecoder().decode(Input.self,from:data)
guard input.url.scheme == "https", input.url.host == "moryybvgocdtevhmaqyd.supabase.co",
      ["/functions/v1/experiment-api/game/access","/functions/v1/experiment-api/game/chat"].contains(input.url.path)
else { exit(1) }
var request=URLRequest(url:input.url,timeoutInterval:49)
request.httpMethod="POST"
request.httpBody=Data(input.body.utf8)
request.allHTTPHeaderFields=input.headers
let session=URLSession(configuration:.ephemeral,delegate:Direct(),delegateQueue:nil)
let semaphore=DispatchSemaphore(value:0)
session.dataTask(with:request){ data,response,error in
    guard let http=response as? HTTPURLResponse,let body=data,error==nil else {exit(2)}
    FileHandle.standardOutput.write(Data("\(http.statusCode)\n".utf8)+body)
    semaphore.signal()
}.resume()
if semaphore.wait(timeout:.now()+52) == .timedOut {exit(3)}
