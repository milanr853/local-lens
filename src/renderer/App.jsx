import { useState, useEffect } from "react";
import ImageModal from "./ImageModal";

function App() {
  const [searchTerm, setSearchTerm] = useState("");
  const [files, setFiles] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [appVersion, setAppVersion] = useState("");
  const [selectedImageData, setSelectedImageData] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(null);

  useEffect(() => {
    window.electronAPI.getAppVersion().then(setAppVersion);
    handleSearch("");
  }, []);

  const handleFolderSelect = async () => {
    setIsLoading(true);
    const indexedFiles = await window.electronAPI.selectFolder();
    setFiles(indexedFiles);
    setIsLoading(false);
  };

  const handleSearch = async (query) => {
    setIsSearching(true);
    const searchResults = await window.electronAPI.search(query);
    setFiles(searchResults);
    setIsSearching(false);
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    handleSearch(searchTerm.trim());
  };

  const handleRowClick = async (file, index) => {
    const imageExtensions = [".jpg", ".jpeg", ".png", ".webp", ".gif"];
    if (imageExtensions.includes(file.type)) {
      const imageDataUrl = await window.electronAPI.getImageData(file.path);
      if (imageDataUrl) {
        setSelectedImageData(imageDataUrl);
        setSelectedIndex(index);
      }
    }
  };

  const handleNext = async () => {
    if (selectedIndex === null || files.length === 0) return;
    const nextIndex = (selectedIndex + 1) % files.length;
    const nextFile = files[nextIndex];
    const imageDataUrl = await window.electronAPI.getImageData(nextFile.path);
    setSelectedImageData(imageDataUrl);
    setSelectedIndex(nextIndex);
  };

  const handlePrev = async () => {
    if (selectedIndex === null || files.length === 0) return;
    const prevIndex = (selectedIndex - 1 + files.length) % files.length;
    const prevFile = files[prevIndex];
    const imageDataUrl = await window.electronAPI.getImageData(prevFile.path);
    setSelectedImageData(imageDataUrl);
    setSelectedIndex(prevIndex);
  };

  const handleCloseModal = () => {
    setSelectedImageData(null);
    setSelectedIndex(null);
  };

  return (
    <div className="flex flex-col h-screen bg-gray-50 text-gray-800 font-sans">
      {/* Header */}
      <header className="p-4 border-b bg-white">
        <div className="flex items-center space-x-3">
          <svg
            className="w-8 h-8 text-blue-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <div>
            <h1 className="text-xl font-bold">Local Lens</h1>
            <p className="text-sm text-gray-500">
              Your AI-powered local file search.
            </p>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-grow p-4 overflow-y-auto">
        <div className="flex items-center space-x-2 mb-4">
          <form
            onSubmit={handleFormSubmit}
            className="flex-grow flex items-center space-x-2"
          >
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search for dogs, legal documents, resumes..."
              className="w-full px-4 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={isSearching || isLoading}
              className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-400 w-32"
            >
              {isSearching ? "Searching..." : "Search"}
            </button>
          </form>
          <button
            onClick={handleFolderSelect}
            disabled={isLoading || isSearching}
            className="px-6 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:bg-gray-400"
          >
            {isLoading ? "Indexing..." : "Select Folder"}
          </button>
        </div>

        {/* Mosaic Grid */}
        {files.length > 0 ? (
          <div
            className="
              grid 
              grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6
              gap-2
            "
          >
            {files.map((file, index) => (
              <div
                key={file.id}
                className="relative aspect-square overflow-hidden bg-gray-100 rounded-md cursor-pointer group"
                onClick={() => handleRowClick(file, index)}
              >
                <img
                  src={`data:image/${file.type.replace(".", "")};base64,${file.thumbnailBase64 || ""}`}
                  alt={file.name}
                  onError={async (e) => {
                    const dataUrl = await window.electronAPI.getImageData(file.path);
                    e.target.src = dataUrl;
                  }}
                  className="object-cover w-full h-full transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute bottom-0 left-0 right-0 bg-black/40 text-white text-xs px-2 py-1 truncate opacity-0 group-hover:opacity-100 transition-opacity">
                  {file.name}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center p-8 text-gray-500 border rounded-md bg-white">
            {isLoading || isSearching
              ? "Loading..."
              : "No files found. Select a folder to index."}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="text-right p-2 text-xs text-gray-400 border-t">
        Version: {appVersion}
      </footer>

      {/* Modal */}
      <ImageModal
        imageUrl={selectedImageData}
        onClose={handleCloseModal}
        onNext={handleNext}
        onPrev={handlePrev}
      />
    </div>
  );
}

export default App;

